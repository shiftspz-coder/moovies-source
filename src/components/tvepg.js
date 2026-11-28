import Controller from '../core/controller'
import Scroll from '../interaction/scroll'
import Activity from '../interaction/activity/activity'

function base(){
    let a = (window.Lampa.Storage.get('tvepg_url', '') || '').trim()

    if(!a) a = 'http://192.168.1.143:8780'
    if(!/^https?:/.test(a)) a = 'http://' + a

    return a.replace(/\/+$/, '')
}

function api(path){
    return fetch(base() + path).then(function(r){ return r.json() })
}

function pad(n){ return n < 10 ? '0' + n : '' + n }

function hm(t){
    let d = new Date(t * 1000)

    return pad(d.getHours()) + ':' + pad(d.getMinutes())
}

function dm(t){
    let d = new Date(t * 1000)

    return pad(d.getDate()) + '.' + pad(d.getMonth() + 1)
}

function upd(sc, el){
    try{ sc.update(el[0], true) }
    catch(e){
        try{ sc.update(el, true) }catch(e2){}
    }
}

function component(object){
    let self = this
    let html = $('<div class="tvepg"></div>')
    let colCh = $('<div class="tvepg__col tvepg__ch"></div>')
    let colPr = $('<div class="tvepg__col tvepg__pr"></div>')
    let colInfo = $('<div class="tvepg__col tvepg__info"></div>')
    let grpBtn = $('<div class="tvepg__grp selector"></div>')
    let scCh = new Scroll({mask: true, over: true, step: 250})
    let scPr = new Scroll({mask: true, over: true, step: 250})
    let chans = []
    let groups = []
    let group = ''
    let cur = null
    let focusCol = 'ch'
    let last = {ch: false, pr: false}
    let dcache = {}
    let infoKey = ''
    let tpick, tdesc

    function fail(){
        self.activity.loader(false)

        colInfo.find('.tvepg__err').removeClass('hide').text('Сервер ТВ не отвечает: ' + base())
    }

    function focusOn(col){
        focusCol = col

        let c = col == 'ch' ? colCh : colPr
        let first = c.find(col == 'ch' ? '.tvepg__chan' : '.tvepg__prog').eq(0)

        Controller.collectionSet(c)
        Controller.collectionFocus(last[col] || first, c)
    }

    function info(c, p){
        colInfo.find('.tvepg__i-ch').text(c.num + '  ' + c.name)
        colInfo.find('.tvepg__i-logo').css('background-image', c.logo ? 'url("' + c.logo + '")' : 'none')

        if(!p){
            infoKey = ''
            colInfo.find('.tvepg__i-title, .tvepg__i-time, .tvepg__i-desc').text('')

            return
        }

        let key = c.id + ':' + p.start

        infoKey = key

        colInfo.find('.tvepg__i-title').text(p.title)
        colInfo.find('.tvepg__i-time').text(hm(p.start) + ' - ' + hm(p.stop) + '  (' + Math.round((p.stop - p.start) / 60) + ' мин)')
        colInfo.find('.tvepg__i-desc').text(dcache[key] || '')

        if(dcache[key] === undefined){
            clearTimeout(tdesc)

            tdesc = setTimeout(function(){
                api('/api/program?id=' + encodeURIComponent(c.id) + '&start=' + p.start).then(function(r){
                    dcache[key] = (r && r.desc) || ''

                    if(infoKey == key) colInfo.find('.tvepg__i-desc').text(dcache[key])
                }).catch(function(){})
            }, 300)
        }
    }

    /*! tvlive1 */
    let mode = 'list'
    let ttune
    let curLive = ''
    let curCh = null

    function hasLive(){
        try{ return typeof AndroidJS !== 'undefined' && !!AndroidJS.liveOpen && AndroidJS.liveHas() === true }
        catch(e){ return false }
    }

    function rectSend(){
        let el = colInfo.find('.tvepg__mini')[0]

        if(!el) return false

        let r = el.getBoundingClientRect()
        let k = window.devicePixelRatio || 1

        if(r.width < 2 || r.height < 2) return false

        try{ AndroidJS.liveRect(Math.round(r.left * k), Math.round(r.top * k), Math.round(r.width * k), Math.round(r.height * k)) }
        catch(e){ return false }

        return true
    }

    function tune(c, force){
        if(!hasLive() || !c) return

        if(!force && curLive === c.id) return

        curLive = c.id
        curCh = c

        api('/api/stream?id=' + encodeURIComponent(c.id)).then(function(r){
            if(curLive !== c.id) return

            if(!r || !r.url) return window.Lampa.Noty.show('Поток недоступен')

            $('body').addClass('tvepg-live')

            if(!rectSend()) return

            try{
                AndroidJS.liveOpen(r.url)
                AndroidJS.liveFull(mode !== 'list')
            }
            catch(e){ window.Lampa.Noty.show('Эфир не запустился') }
        }).catch(function(){
            window.Lampa.Noty.show('Сервер ТВ не отвечает')
        })
    }

    function tuneSoon(c){
        if(!hasLive()) return

        clearTimeout(ttune)

        ttune = setTimeout(function(){ tune(c) }, 600)
    }

    function goFull(c){
        tune(c)

        mode = 'full'

        $('body').addClass('tvepg-full')
        html.removeClass('tvepg--ov').addClass('tvepg--full')

        try{ AndroidJS.liveFull(true) }catch(e){}

        Controller.toggle('tvfull')
    }

    function exitFull(){
        mode = 'list'

        $('body').removeClass('tvepg-full')
        html.removeClass('tvepg--full tvepg--ov')

        try{ AndroidJS.liveFull(false) }catch(e){}

        rectSend()

        Controller.toggle('content')
    }

    function openOv(){
        mode = 'ov'

        html.removeClass('tvepg--full').addClass('tvepg--ov')

        Controller.toggle('content')
    }

    function closeOv(){
        mode = 'full'

        html.removeClass('tvepg--ov').addClass('tvepg--full')

        Controller.toggle('tvfull')
    }

    function step(d){
        if(!chans.length) return

        let i = curCh ? chans.findIndex(function(x){ return x.id == curCh.id }) : -1
        let n = chans[(i + d + chans.length) % chans.length]

        tune(n)

        window.Lampa.Noty.show(n.num + '  ' + n.name)
    }

    function stopLive(){
        clearTimeout(ttune)

        curLive = ''
        mode = 'list'

        $('body').removeClass('tvepg-live tvepg-full')
        html.removeClass('tvepg--full tvepg--ov')

        if(hasLive()){ try{ AndroidJS.liveStop() }catch(e){} }
    }

    function play(c, p, state){
        let L = window.Lampa

        if(p && state == 'next') return L.Noty.show('Передача ещё не началась')

        if(hasLive() && !(p && state == 'past')) return goFull(c)

        let q = '/api/stream?id=' + encodeURIComponent(c.id)

        if(p && state == 'past') q += '&start=' + p.start + '&dur=' + (p.stop - p.start)

        api(q).then(function(r){
            if(!r || !r.url) return L.Noty.show(r && r.error ? 'Архив недоступен: ' + r.error : 'Поток недоступен')

            /*! tvplay1 */
            stopLive()
            L.Player.play({url: r.url, title: (p ? p.title + ' · ' : '') + c.name, iptv: true, launch_player: 'android'})
            if(L.Player.runas) L.Player.runas('')
        }).catch(function(){
            L.Noty.show('Сервер ТВ не отвечает')
        })
    }

    function drawProgs(c, list){
        let now = Math.floor(Date.now() / 1000)
        let day = ''
        let live = false

        scPr.clear()
        last.pr = false

        list.forEach(function(p){
            let d = dm(p.start)

            if(d !== day){
                day = d

                scPr.append($('<div class="tvepg__day"></div>').text(d))
            }

            let state = p.stop <= now ? 'past' : p.start <= now ? 'live' : 'next'
            let el = $('<div class="tvepg__prog selector"><span class="tvepg__t"></span><span class="tvepg__tt"></span></div>').addClass('tvepg__prog--' + state)

            el.find('.tvepg__t').text(hm(p.start))
            el.find('.tvepg__tt').text(p.title)

            el.on('hover:focus', function(){
                last.pr = el

                upd(scPr, el)
                info(c, p)
            })

            el.on('hover:enter', function(){ play(c, p, state) })

            scPr.append(el)

            if(state == 'live' && !live) live = el
        })

        if(live) last.pr = live
    }

    function loadProgs(c){
        let now = Math.floor(Date.now() / 1000)
        let from = now - Math.max(1, c.arch || 1) * 86400
        let url = '/api/programs?id=' + encodeURIComponent(c.id) + '&from=' + from + '&to=' + (now + 2 * 86400)

        api(url).then(function(list){
            if(cur !== c) return

            drawProgs(c, list)
        }).catch(function(){})
    }

    function pick(c){
        cur = c

        info(c, c.now)

        clearTimeout(tpick)

        tpick = setTimeout(function(){ loadProgs(c) }, 250)
    }

    function drawChans(){
        let now = Math.floor(Date.now() / 1000)

        scCh.clear()
        scPr.clear()

        last.ch = false
        last.pr = false
        cur = null

        chans.forEach(function(c){
            let p = c.now
            let pct = p && p.stop > p.start ? Math.max(0, Math.min(100, Math.round((now - p.start) * 100 / (p.stop - p.start)))) : 0
            let el = $('<div class="tvepg__chan selector"><div class="tvepg__num"></div><div class="tvepg__txt"><div class="tvepg__name"></div><div class="tvepg__now"></div><div class="tvepg__bar"><div></div></div></div><div class="tvepg__arch"></div></div>')

            el.find('.tvepg__num').text(c.num)
            el.find('.tvepg__name').text(c.name)
            el.find('.tvepg__now').text(p ? hm(p.start) + ' ' + p.title : '')
            el.find('.tvepg__bar div').css('width', pct + '%')

            if(c.arch) el.find('.tvepg__arch').text('арх')

            el.on('hover:focus', function(){
                last.ch = el

                upd(scCh, el)

                if(cur !== c) pick(c)

                tuneSoon(c)
            })

            el.on('hover:enter', function(){ play(c, false, 'live') })

            scCh.append(el)
        })
    }

    function loadChans(){
        self.activity.loader(true)

        grpBtn.text(group)

        Storage_set('tvepg_group', group)

        return api('/api/channels?group=' + encodeURIComponent(group)).then(function(list){
            chans = list

            drawChans()

            self.activity.loader(false)

            if(window.Lampa.Controller.enabled().name == 'content') focusOn('ch')
        }).catch(fail)
    }

    function Storage_set(k, v){
        try{ window.Lampa.Storage.set(k, v) }catch(e){}
    }

    function chooseGroup(){
        let L = window.Lampa
        let en = L.Controller.enabled().name

        L.Select.show({
            title: 'Группа каналов',
            items: groups.map(function(g){
                return {title: g.name, subtitle: g.count + ' каналов', value: g.name, selected: g.name == group}
            }),
            onBack: function(){ L.Controller.toggle(en) },
            onSelect: function(a){
                L.Controller.toggle(en)

                if(a.value !== group){
                    group = a.value

                    loadChans()
                }
            }
        })
    }

    this.create = function(){
        colInfo.html('<div class="tvepg__mini"></div><div class="tvepg__err hide"></div><div class="tvepg__i-logo"></div><div class="tvepg__i-ch"></div><div class="tvepg__i-title"></div><div class="tvepg__i-time"></div><div class="tvepg__i-desc"></div>')

        if(hasLive()) html.addClass('tvepg--live')

        colCh.append(grpBtn).append(scCh.render())
        colPr.append(scPr.render())
        html.append(colCh).append(colPr).append(colInfo)

        grpBtn.on('hover:enter', chooseGroup)
        grpBtn.on('hover:focus', function(){ last.ch = grpBtn })

        this.activity.loader(true)

        api('/api/groups').then(function(g){
            groups = g

            if(!groups.length) return fail()

            let saved = window.Lampa.Storage.get('tvepg_group', '')

            group = groups.some(function(x){ return x.name == saved }) ? saved : groups[0].name

            return loadChans()
        }).catch(fail)

        return this.render()
    }

    this.start = function(){
        Controller.add('tvfull', {
            invisible: true,
            toggle: function(){},
            left: openOv,
            right: function(){},
            enter: openOv,
            up: function(){ step(-1) },
            down: function(){ step(1) },
            back: exitFull
        })

        if(cur && hasLive()) tune(cur, true)

        Controller.add('content', {
            link: this,
            invisible: true,
            toggle: function(){ focusOn(focusCol) },
            left: function(){
                if(focusCol == 'pr') focusOn('ch')
                else if(last.ch === grpBtn){ if(mode == 'ov') closeOv(); else Controller.toggle('menu') }
                else chooseGroup()
            },
            right: function(){
                if(focusCol == 'ch' && colPr.find('.selector').length) focusOn('pr')
            },
            up: function(){
                if(Navigator.canmove('up')) Navigator.move('up')
                else Controller.toggle('head')
            },
            down: function(){
                if(Navigator.canmove('down')) Navigator.move('down')
            },
            back: function(){
                if(mode == 'ov') closeOv()
                else Activity.backward()
            }
        })

        Controller.toggle('content')
    }

    this.pause = function(){ stopLive() }

    this.stop = function(){ stopLive() }

    this.render = function(){
        return html
    }

    this.destroy = function(){
        clearTimeout(tpick)
        clearTimeout(tdesc)

        stopLive()
        scCh.destroy()
        scPr.destroy()

        html.remove()
    }
}

export default component
// END
