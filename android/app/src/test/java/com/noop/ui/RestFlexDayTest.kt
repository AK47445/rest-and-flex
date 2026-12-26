package com.noop.ui

import com.noop.data.DailyMetric
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

/** What the Rest & Flex home screen is given for a day. */
class RestFlexDayTest {
    @Test
    fun passesReadingsThroughUnchanged() {
        val day = restFlexDay(DailyMetric(deviceId = "s", day = "2026-12-26", recovery = 71.4, strain = 55.0, steps = 8000))
        assertEquals(mapOf("day" to "2026-12-26", "recovery" to 71.4, "strain" to 55.0, "steps" to 8000), day)
    }

    @Test
    fun leavesOutWhatWasNotMeasured() {
        val day = restFlexDay(DailyMetric(deviceId = "s", day = "2026-12-26", avgHrv = Double.NaN))
        assertFalse("recovery" in day)
        assertFalse("avgHrv" in day)
    }
}
