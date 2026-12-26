#if os(iOS)
import SwiftUI
import WebKit
import StrandAnalytics
import WhoopStore

/// The Rest & Flex home screen: a page bundled with the app, fed from this phone's own database and the live strap. Twin of
/// Android's `RestFlexScreen`; both show the same page, built from `restflex/`.
struct RestFlexView: View {
    /// Asked to open another screen, by name. The shell decides which names it accepts.
    let onOpen: (String) -> Void

    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var live: LiveState
    @EnvironmentObject private var repo: Repository
    @State private var stress: RestFlexStress?
    @State private var today = Repository.logicalDayKey(Date())

    var body: some View {
        GeometryReader { geo in
            RestFlexPage(
                live: liveJSON(pad: geo.safeAreaInsets.bottom),
                daysKey: "\(repo.refreshSeq)|\(repo.days.count)|\(today)",
                days: { repo.days.suffix(RestFlexPage.dayCount).map(RestFlexPage.day) },
                onOpen: onOpen
            )
            .ignoresSafeArea(edges: .bottom)
        }
        .background(RestFlexPage.backdropTop.ignoresSafeArea())
        // Stress is scored in half-hour steps, so this asks as rarely as the app's own widget does.
        .task {
            while !Task.isCancelled {
                today = Repository.logicalDayKey(Date())
                if let scored = await StressDayCurve.today(repo: repo) {
                    stress = scored.result.timeline.last { $0.level != nil }.map { point in
                        let at = Date(timeIntervalSince1970: TimeInterval(point.startTs))
                        return RestFlexStress(level: point.level ?? 0, at: at.formatted(date: .omitted, time: .shortened))
                    }
                }
                try? await Task.sleep(for: .seconds(15 * 60))
            }
        }
    }

    private func liveJSON(pad: CGFloat) -> [String: Any] {
        var now: [String: Any] = ["connected": live.connected, "syncing": live.backfilling]
        if live.connected, let bpm = model.bpm { now["bpm"] = bpm }
        if let battery = live.batteryPct, battery.isFinite { now["battery"] = Int(battery.rounded()) }
        if let stress { now["stress"] = stress.level; now["stressAt"] = stress.at }
        return ["today": today, "pad": Double(pad), "live": now]
    }
}

/// The newest stress reading, with the clock time it belongs to.
private struct RestFlexStress: Equatable {
    let level: Double
    let at: String
}

/// The web view itself. The page can't reach the network at all: every http(s) load is blocked by a content rule, so nothing it is
/// given can leave the phone.
private struct RestFlexPage: UIViewRepresentable {
    /// How many days of history the home screen gets: eight weeks, enough for its trends and badges.
    static let dayCount = 56
    /// The page's own top color, so the status bar area matches it.
    static let backdropTop = Color(red: 35 / 255, green: 40 / 255, blue: 51 / 255)

    let live: [String: Any]
    let daysKey: String
    let days: () -> [[String: Any]]
    let onOpen: (String) -> Void

    /// One daily row in the shape the page reads (`RF.fromNoop` in web/core.js). A missing reading is left out, never sent as a zero.
    static func day(_ d: DailyMetric) -> [String: Any] {
        var out: [String: Any] = ["day": d.day]
        let readings: [(String, Double?)] = [
            ("recovery", d.recovery), ("totalSleepMin", d.totalSleepMin), ("strain", d.strain), ("steps", d.steps.map(Double.init)),
            ("avgHrv", d.avgHrv), ("restingHr", d.restingHr.map(Double.init)), ("efficiency", d.efficiency), ("deepMin", d.deepMin),
            ("remMin", d.remMin), ("lightMin", d.lightMin), ("respRateBpm", d.respRateBpm), ("skinTempDevC", d.skinTempDevC),
            ("spo2Pct", d.spo2Pct), ("activeKcalEst", d.activeKcalEst), ("exerciseCount", d.exerciseCount.map(Double.init)),
        ]
        for (name, value) in readings {
            if let value, value.isFinite { out[name] = value }
        }
        return out
    }

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let bridge = """
        window.RFNative = {
          open: function (n) { webkit.messageHandlers.restflex.postMessage('open:' + n); },
          ready: function () { webkit.messageHandlers.restflex.postMessage('ready'); }
        };
        """
        let config = WKWebViewConfiguration()
        config.userContentController.addUserScript(
            WKUserScript(source: bridge, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        config.userContentController.add(WeakHandler(context.coordinator), name: "restflex")

        let web = WKWebView(frame: .zero, configuration: config)
        web.isOpaque = false
        web.backgroundColor = .clear
        web.scrollView.backgroundColor = .clear
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.showsVerticalScrollIndicator = false
        web.navigationDelegate = context.coordinator
        context.coordinator.web = web
        context.coordinator.load()
        return web
    }

    func updateUIView(_ web: WKWebView, context: Context) {
        context.coordinator.page = self
        context.coordinator.push()
    }

    @MainActor
    final class Coordinator: NSObject, WKNavigationDelegate {
        weak var web: WKWebView?
        var page: RestFlexPage?
        private var ready = false
        private var sentDays = ""
        private var sentLive = Data()

        func load() {
            guard let file = Bundle.main.url(forResource: "restflex-home", withExtension: "html") else { return }
            let block = #"[{"trigger":{"url-filter":"^https?://"},"action":{"type":"block"}}]"#
            WKContentRuleListStore.default().compileContentRuleList(
                forIdentifier: "restflex-offline", encodedContentRuleList: block
            ) { [weak self] rules, _ in
                // No rules, no page: it is only ever shown with the network shut off.
                guard let web = self?.web, let rules else { return }
                web.configuration.userContentController.add(rules)
                web.loadFileURL(file, allowingReadAccessTo: file)
            }
        }

        func push() {
            guard ready, let web, let page,
                  let live = try? JSONSerialization.data(withJSONObject: page.live, options: .sortedKeys) else { return }
            let newDays = page.daysKey != sentDays
            guard newDays || live != sentLive else { return }
            var message = page.live
            if newDays { message["days"] = page.days() }
            guard let data = try? JSONSerialization.data(withJSONObject: message),
                  let json = String(data: data, encoding: .utf8) else { return }
            sentDays = page.daysKey
            sentLive = live
            web.evaluateJavaScript("window.RFPush(\(json))")
        }

        func received(_ text: String) {
            if text == "ready" {
                ready = true
                sentDays = ""
                push()
                #if DEBUG
                tapForScreenshot()
                #endif
            } else if text.hasPrefix("open:") {
                page?.onOpen(String(text.dropFirst(5)))
            }
        }

        #if DEBUG
        /// `--rf-tap <css selector>`: press something on the page, so an automated check can follow the real path from the page to a
        /// native screen.
        private func tapForScreenshot() {
            let args = CommandLine.arguments
            guard let i = args.firstIndex(of: "--rf-tap"), i + 1 < args.count,
                  let data = try? JSONSerialization.data(withJSONObject: [args[i + 1]]),
                  let selector = String(data: data, encoding: .utf8) else { return }
            DispatchQueue.main.asyncAfter(deadline: .now() + 4) { [weak self] in
                self?.web?.evaluateJavaScript("document.querySelector(\(selector)[0]).click()")
            }
        }
        #endif

        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping @MainActor @Sendable (WKNavigationActionPolicy) -> Void) {
            guard let url = action.request.url, !url.isFileURL else { return decisionHandler(.allow) }
            // The page itself never navigates. A web link the person taps opens in the browser.
            if action.navigationType == .linkActivated, url.scheme == "https" { UIApplication.shared.open(url) }
            decisionHandler(.cancel)
        }

        /// iOS can drop a backgrounded page to save memory. Start it again rather than leave a blank home.
        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
            ready = false
            webView.reload()
        }
    }

    /// The content controller keeps its handlers alive, so it gets this instead of the coordinator.
    private final class WeakHandler: NSObject, WKScriptMessageHandler {
        weak var target: Coordinator?
        init(_ target: Coordinator) { self.target = target }
        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
            if let text = message.body as? String { target?.received(text) }
        }
    }
}
#endif
