"""Packs the pages into one file. `python3 build.py demo` makes the demo page, `python3 build.py app OUT` the phone app's home screen."""
import re,base64,sys,os
kind=sys.argv[1]; out=sys.argv[2] if len(sys.argv)>2 else 'dist/index.html'
h=open('index.html').read();c=open('web/app.css').read()
c=re.sub(r'''url\(["']?([^)"']+\.woff2)[^)"']*["']?\)''',lambda m:'url(data:font/woff2;base64,'+base64.b64encode(open('web/'+re.sub(r'^(\./|web/)','',m.group(1)),'rb').read()).decode()+')',c)
h=re.sub(r'<link [^>]*>','',h)
if kind=='demo': h=h.replace('</title>','</title><meta name="claude:search" content="A demo of Rest &amp; Flex, an app where friends compare recovery, sleep, strain and steps from a fitness strap. Shows last night\'s sleep stages and body readings, a crew leaderboard with a crown, a weekly challenge and badges. All friends and numbers are made up.">',1)
h=h.replace('</head>','<style>'+c+'</style></head>')
h=re.sub(r'<script src="([^"]+)"></script>',lambda m:'<script>'+open(m.group(1)).read()+'</script>',h)
os.makedirs(os.path.dirname(out),exist_ok=True);open(out,'w').write(h);print(out,len(h))
