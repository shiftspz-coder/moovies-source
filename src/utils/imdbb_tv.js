const ICO = '<svg xmlns="http://www.w3.org/2000/svg" width="1.2em" height="1.2em" viewBox="0 0 48 48"><g fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="12" width="38" height="25" rx="3"/><path d="M17 42h14M24 37v5M16 5l8 7 8-7"/></g></svg>'
let tries = 0
let li = null

function place(){
    if(!li) return

    let rus = li.parent().find('[data-rus]').eq(0)
    let tv = li.parent().find('[data-action="tv"]').eq(0)
    let after = rus.length ? rus : tv

    if(after.length && !after.next().is(li)) after.after(li)
}

function add(){
    let L = window.Lampa

    if(!L || !L.Storage || !L.Activity) return false

    let list = $('.menu .menu__list').eq(0)

    if(!list.length) return false

    if(!list.find('[data-tvepg]').length){
        li = $('<li class="menu__item selector" data-tvepg="1"><div class="menu__ico">' + ICO + '</div><div class="menu__text">ТВ</div></li>')

        li.on('hover:enter', function(){
            L.Activity.push({url: '', title: 'ТВ', component: 'tvepg', page: 1})
        })

        list.append(li)
    }

    place()

    return true
}

setInterval(place, 2000)

let timer = setInterval(function(){
    tries++

    if(add() || tries > 240) clearInterval(timer)
}, 500)
// END
