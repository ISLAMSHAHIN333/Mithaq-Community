from Interface import browser,click

with browser(360,780) as p:
    js=p.evaluate
    def tap(a):click(p,a)
    tap('welcome');tap('enableService');js('cycle(true)')
    tap('go:settings');tap('go:bubbleSettings')
    p.fill('#bubbleSize','28');p.fill('#bubbleOpacity','76');tap('toggle:bubbleVib')
    tap('bubbleSave')
    assert js("get('bubbleOptions')")=={'size':28,'opacity':76,'keys':True,'vib':False}
    tap('bubblePermission');tap('yes')
    assert js("calls.some(x=>x[0]==='perm'&&x[1]==='bubbleKeys')")
    tap('go:list');tap('group:d');tap('show:0');tap('bubbleStart')
    assert js("JSON.parse(calls.filter(c=>c[0]==='bubbleStart').pop()[1]).receipt")==''
    js("detail={...A.d[0],receipt:'a'};go('detail');mock.overlay=false;cycle(true)")
    tap('bubbleStart');tap('no');assert js("screen==='detail'")
    js("mock.overlay=true;cycle(true)");tap('bubbleStart')
    assert js("JSON.parse(calls.filter(c=>c[0]==='bubbleStart').pop()[1]).receipt")== 'a'
    js("put('continuous',{title:'Z',text:'Z',count:37});mock.bubbleActive=true;put('native:'+today,{continuous:{Z:36},receipts:{Z:1}});cycle(true)")
    assert js("total()===37&&report().byDay[today].balance===37&&report().byDay[today].ack===1&&report().byDay[today].continuous===36")
    tap('bubblePause');js("mock.bubbleActive=false;cycle(true)");tap('bubbleResume');tap('bubbleEnd');tap('yes')
    assert js("calls.filter(c=>c[0]==='bubbleEnd').length===1")
    js("raw('continuous','');put('lastDhikr',detail);raw('acked','a');go('home')")
    tap('bubbleLast');assert js("JSON.parse(calls.filter(c=>c[0]==='bubbleStart').pop()[1]).receipt")== 'a'
    assert js("document.body.scrollWidth<=innerWidth")
print('Bubble controls and shared statistics passed')
