#!/usr/bin/env python3
"""Makes the translated pages: public/<code>/index.html and comments.html, from the English pages and i18n/<code>.txt.

Run it after changing an English page or a translation (python3 i18n/build.py), then commit what it wrote.
A .txt file is one text per line, in the order of en() below; blank lines split the groups, {..} marks a link.
Unit names and menu words come from the game's own translations (TERMS), so site and game say the same.
"""
import html, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
PUB = os.path.join(HERE, '..', 'public')
SITE = 'https://salvagewars.net'
CODES = 'en tr ru es de fr pt it id uk pl cs bg sr az kk uz ky be tk'.split()
NAMES = dict(zip(CODES, ['English', 'Türkçe', 'Русский', 'Español', 'Deutsch', 'Français', 'Português', 'Italiano', 'Bahasa Indonesia', 'Українська',
                         'Polski', 'Čeština', 'Български', 'Srpski', 'Azərbaycanca', 'Қазақша', "O'zbekcha", 'Кыргызча', 'Беларуская', 'Türkmençe']))
TERMS = json.load(open(os.path.join(HERE, 'terms.json'), encoding='utf-8'))  # robodog tank heli sam gatherer fpv single campaign multi coop feedback comments share privacy
SIZES = [14, 13, 7, 5, 10, 6, 12, 8, 4, 24]
NAME = '<span translate="no" class="notranslate">Salvage Wars</span>'


def load(code):
    groups = [g.split('\n') for g in open(os.path.join(HERE, code + '.txt'), encoding='utf-8').read().strip().split('\n\n')]
    assert [len(g) for g in groups] == SIZES, (code, [len(g) for g in groups])
    return groups


def link(text, href):
    a, b, c = re.fullmatch(r'(.*)\{(.*)\}(.*)', text).groups()
    return f'{html.escape(a, False)}<a href="{href}">{html.escape(b, False)}</a>{html.escape(c, False)}'


def swap(page, old, new, count=1):
    assert page.count(old) == count, (page.count(old), old[:90])
    return page.replace(old, new)


def url(code, page):
    return SITE + ('/' if code == 'en' else f'/{code}/') + page


def frame(page, code, name):
    """What every version has, the English one too: links to the other languages, and the first visit goes to the visitor's own."""
    alt = ''.join(f'  <link rel="alternate" hreflang="{c}" href="{url(c, name)}">\n' for c in CODES) + f'  <link rel="alternate" hreflang="x-default" href="{url("en", name)}">\n'
    pick = ''
    if code == 'en':
        pick = ('  <script>(function(){try{var c="' + ' '.join(CODES) + '".split(" "),s=localStorage.getItem("lang"),n=[].concat(s||navigator.languages||navigator.language||[]);'
                'for(var i=0;i<n.length;i++){var l=String(n[i]).slice(0,2).toLowerCase();if(c.indexOf(l)<0)continue;if(l!=="en")location.replace("/"+l+"/' + name + '"+location.search+location.hash);return}}catch(e){}})()</script>\n')
    head = f'  <!--langs-->\n{pick}  <link rel="canonical" href="{url(code, name)}">\n{alt}  <!--/langs-->\n'
    page = re.sub(r'  <!--langs-->.*?<!--/langs-->\n', '', page, flags=re.S).replace('</head>', head + '</head>')
    items = ''.join(f'<li><a href="{"/" if c == "en" else "/" + c + "/"}{name}" hreflang="{c}" lang="{c}" data-lang="{c}"{" aria-current=\"true\"" if c == code else ""}>{html.escape(NAMES[c], False)}</a></li>' for c in CODES)
    menu = f'<!--menu--><details class="langs notranslate" translate="no"><summary aria-label="Language: {NAMES[code]}">{html.escape(NAMES[code], False)}</summary><ul>{items}</ul></details><!--/menu-->'
    page = re.sub(r'\n      <!--menu-->.*?<!--/menu-->', '', page, flags=re.S)
    return swap(page, '      </nav>\n    </div>\n  </header>', f'      </nav>\n      {menu}\n    </div>\n  </header>')


def both(p, code, g, t):
    gen, foot = g[0], g[8]
    e = lambda s: html.escape(s, False)
    p = swap(p, '<html lang="en">', f'<html lang="{"sr-Latn" if code == "sr" else code}">')
    p = swap(p, 'Skip to content', e(gen[0]))
    p = p.replace('aria-label="Main"', 'aria-label="Salvage Wars"').replace('aria-label="Links"', 'aria-label="Salvage Wars"')
    p = p.replace('>Back to top<', f'>{e(gen[13])}<')
    p = swap(p, 'Made by Baha Kalmurat. Questions or requests to delete your data:', f'{e(foot[1])} {e(foot[2])}')
    p = swap(p, '<a href="/privacy.html">Privacy policy</a>', f'<a href="/privacy.html" hreflang="en">{e(t["privacy"])} (EN)</a>')
    p = swap(p, '<a href="/terms.html">Terms</a>', f'<a href="/terms.html" hreflang="en">{e(foot[3])} (EN)</a>')
    p = p.replace('class="brand" href="/"', f'class="brand" href="/{code}/"').replace('href="/comments"', f'href="/{code}/comments"').replace('href="/#', f'href="/{code}/#')
    return p


def script(words):
    return '  <script>window.SW_T=' + json.dumps(words, ensure_ascii=False).replace('</', '<\\/') + '</script>\n'


def index(src, code):
    g, t = load(code), TERMS[code]
    gen, how, un, modes, shots, get, form, st, foot, com = g
    e = lambda s: html.escape(s, False)
    colon = ' :' if code == 'fr' else ':'
    p = both(src, code, g, t)
    p = swap(p, 'Salvage Wars: a mobile RTS where wrecks are worth fighting for', f'Salvage Wars{colon} {e(gen[1])}')
    p = re.sub(r'(<meta name="description" content=")[^"]*', lambda m: m[1] + html.escape('Salvage Wars. ' + gen[8]), p)
    p = re.sub(r'(<meta property="og:description" content=")[^"]*', lambda m: m[1] + html.escape(gen[8]), p)
    p = swap(p, '<meta property="og:url" content="https://salvagewars.net/">', f'<meta property="og:url" content="{url(code, "")}">')
    for h, i in (('how', 2), ('units', 3), ('campaign', 4), ('get', 5), ('feedback', 6), ('community', 7)):
        p, n = re.subn(rf'(<nav class="site-nav".*?<a href="#{h}">)[^<]*', lambda m: m[1] + e(gen[i]), p, count=1, flags=re.S); assert n
    p = re.sub(r'(<p class="hero-lede">)[^<]*', lambda m: m[1] + e(gen[8]), p)
    p = swap(p, '>Get it on Google Play<', f'>{e(gen[9])}<', 2)
    p = swap(p, '>See the battles<', f'>{e(gen[10])}<')
    p = swap(p, '>Pause video<', f'>{e(gen[11])}<')
    # How it plays: the intro, then six steps with a heading and a text each
    a, b = p.index('id="how"'), p.index('id="units"')
    part = p[a:b]
    part = swap(part, '<h2>How it plays</h2>', f'<h2>{e(gen[2])}</h2>')
    part = re.sub(r'(<p class="intro">)[^<]*', lambda m: m[1] + e(how[0]), part)
    it = iter(how[1:])
    part = re.sub(r'<(h3|p)>[^<]*</\1>', lambda m: f'<{m[1]}>{e(next(it))}</{m[1]}>', part)
    p = p[:a] + part + p[b:]
    a, b = p.index('id="units"'), p.index('id="campaign"')
    part = p[a:b]
    part = swap(part, '<h2>The units</h2>', f'<h2>{e(gen[3])}</h2>').replace('Units in the game', e(gen[3]))
    part = re.sub(r'(<p class="intro">)[^<]*', lambda m: m[1] + e(un[0]), part)
    rows = iter(zip([t[k] for k in ('robodog', 'tank', 'heli', 'sam', 'gatherer', 'fpv')], un[1:]))
    part = re.sub(r'<th scope="row">[^<]*</th><td>[^<]*</td>', lambda m: (lambda r: f'<th scope="row">{e(r[0])}</th><td>{e(r[1])}</td>')(next(rows)), part)
    p = p[:a] + part + p[b:]
    a, b = p.index('id="campaign"'), p.index('id="screens"')
    part = p[a:b]
    part = swap(part, '<h2>Single player</h2>', f'<h2>{e(t["single"])}</h2>')
    paras = iter([(t['campaign'], modes[0]), (modes[1], modes[2]), (modes[3], modes[4])])
    part = re.sub(r'<p class="intro"><strong>[^<]*</strong>[^<]*</p>', lambda m: (lambda r: f'<p class="intro"><strong>{e(r[0])}{colon}</strong> {e(r[1])}</p>')(next(paras)), part)
    part = swap(part, '<h3>Multiplayer</h3>', f'<h3>{e(t["multi"])}</h3>')
    part = swap(part, '<li>Co-op against AI</li>', f'<li>{e(t["coop"])}</li>')
    part = swap(swap(part, '<li>1v1 matches</li>', '<li>1v1</li>'), '<li>2v2 matches</li>', '<li>2v2</li>')
    p = p[:a] + part + p[b:]
    # Screenshots: the caption also says what the picture shows
    a, b = p.index('id="screens"'), p.index('id="get"')
    part = p[a:b]
    part = swap(part, '<h2>Screenshots</h2>', f'<h2>{e(shots[0])}</h2>').replace('aria-label="Screenshots"', f'aria-label="{html.escape(shots[0])}"').replace('aria-label="Multiplayer screenshots"', f'aria-label="{html.escape(t["multi"])}"')
    part = swap(part, '<h3 class="gallery-title">Multiplayer</h3>', f'<h3 class="gallery-title">{e(t["multi"])}</h3>')
    caps = iter(shots[1:9] + ['1v1, 2v2', t['coop'], shots[9]])
    part = re.sub(r'alt="[^"]*"([^>]*>\s*)<figcaption>[^<]*', lambda m: (lambda c: f'alt="{html.escape(c)}"{m[1]}<figcaption>{e(c)}')(next(caps)), part)
    p = p[:a] + part + p[b:]
    p = swap(p, '<h2>Get the game</h2>', f'<h2>{e(gen[5])}</h2>')
    p = re.sub(re.escape(NAME) + r' is out now[^<]*', lambda m: NAME + ' ' + e(get[0]), p)
    p = swap(p, '<h3>What you get</h3>', f'<h3>{e(get[1])}</h3>')
    for old, new in zip(('A four-episode tutorial campaign', '56 missions with up to three stars each', 'Skirmish and Quick Match against an AI that adapts to you', 'Co-op, 1v1 and 2v2 online'), get[2:]):
        p = swap(p, f'<li>{old}</li>', f'<li>{e(new)}</li>')
    # The form
    p = swap(p, '<h2>Send feedback</h2>', f'<h2>{e(t["feedback"])}</h2>')
    p = re.sub(r"Found a bug, have an idea[^<]*", lambda m: e(form[0]), p)
    for old, new in (('What is it about?</label>', form[1] + '</label>'), ('>A bug<', f'>{form[2]}<'), ('>An idea<', f'>{form[3]}<'), ('>Balance: a unit is too strong or too weak<', f'>{form[4]}<'),
                     ('>Something else<', f'>{form[5]}<'), ('>Your message<', f'>{form[6]}<'), ('>For a bug, say what you did and what happened.<', f'>{form[7]}<'),
                     ('>Game version <', f'>{form[8]} <'), ('>Email, if you want a reply <', f'>{form[10]} <'), ('<button class="btn" type="submit">Send feedback<', f'<button class="btn" type="submit">{t["feedback"]}<')):
        p = swap(p, old, new)
    p = swap(p, '>(optional)<', f'>{form[9]}<', 2)
    p = swap(p, 'I agree to the <a href="/privacy.html">privacy policy</a>.', link(form[11], '/privacy.html'))
    p = swap(p, '<h2>Community</h2>', f'<h2>{e(gen[7])}</h2>')
    p = re.sub(r'Talk with other players[^<]*', lambda m: e(foot[0]), p)
    p = swap(p, '>Player comments<', f'>{e(t["comments"])}<', 2)
    p = swap(p, '>Share<', f'>{e(t["share"])}<')
    words = {'Pause video': gen[11], 'Play video': gen[12], 'Send feedback': t['feedback'], 'Sending…': st[0], 'Fill in the required fields and tick the box to continue.': st[1],
             'Sent. Thank you.': st[2], 'Sent. Thank you, we read every message.': st[2], 'Something went wrong. Try again in a minute.': st[3], 'Something went wrong on our side. Try again in a minute.': st[3],
             'Could not reach the server. Check your connection and try again.': st[4], 'Write a few words about what you want to tell us.': st[5],
             'That reply email address is not valid. Fix it or leave it empty.': st[6], 'Tick the box to agree to the privacy policy.': st[1], 'Link copied.': st[7],
             'a mobile RTS where every wreck is worth something.': gen[1]}
    return swap(p, '  <script src="/site.js"></script>\n', script(words) + '  <script src="/site.js"></script>\n')


def comments(src, code):
    g, t = load(code), TERMS[code]
    gen, st, c = g[0], g[7], g[9]
    e = lambda s: html.escape(s, False)
    p = both(src, code, g, t)
    p = swap(p, 'Player comments | Salvage Wars', f'{e(t["comments"])} | Salvage Wars')
    p = re.sub(r'(<meta name="description" content=")[^"]*', lambda m: m[1] + html.escape('Salvage Wars: ' + t['comments']), p)
    p = swap(p, '>Community</a>', f'>{e(gen[7])}</a>')
    p = swap(p, '>Private feedback<', f'>{e(c[0])}<')
    p = swap(p, '<h2>Player comments</h2>', f'<h2>{e(t["comments"])}</h2>')
    p = re.sub(r"Ideas, opinions, what you'd like next\..*? instead\.", lambda m: link(c[1], f'/{code}/#feedback'), p)
    p = re.sub(r'Keep it friendly[^<]*', lambda m: e(c[2]), p)
    p = swap(p, 'Replying to <strong', f'{e(c[3])} <strong')
    for old, new in (('>cancel<', c[4]), ('>Nickname<', c[5]), ('>Your comment<', c[6]), ('>Post comment<', c[8]), ('>Latest<', c[9]), ('>Loading comments…<', c[10])):
        p = swap(p, old, f'>{e(new)}<')
    p = swap(p, 'I understand my nickname and comment are public, and I agree to the <a href="/privacy.html">privacy policy</a>.', link(c[7], '/privacy.html'))
    words = {'Reply': c[11], 'Report': c[12], 'Reported': c[13], 'Could not report': c[14], 'Tap again to report': c[15], 'No comments yet. Be the first!': c[16],
             'Could not load comments. Try again later.': c[17], 'Posting…': c[18], 'Fill in your nickname and comment, and tick the box.': c[19], 'Enter a nickname.': c[19],
             'Tick the box to agree to the privacy policy.': c[19], 'Posted.': c[20], 'Posted. Thanks!': c[20], "Please keep it friendly - the comment has words we don't allow.": c[21],
             "Links aren't allowed in comments.": c[22], "You're posting a lot - wait a few minutes and try again.": c[23], 'Write a few words.': st[5],
             'Something went wrong. Try again in a minute.': st[3], 'Something went wrong on our side. Try again in a minute.': st[3],
             'Could not reach the server. Check your connection and try again.': st[4], 'Post comment': c[8]}
    return swap(p, '  <script src="/comments.js"></script>\n', script(words) + '  <script src="/comments.js"></script>\n')


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'w', encoding='utf-8').write(text)


for file, name, make in (('index.html', '', index), ('comments.html', 'comments', comments)):
    src = open(os.path.join(PUB, file), encoding='utf-8').read()
    plain = re.sub(r'\n      <!--menu-->.*?<!--/menu-->', '', re.sub(r'  <!--langs-->.*?<!--/langs-->\n', '', src, flags=re.S), flags=re.S)
    write(os.path.join(PUB, file), frame(plain, 'en', name))
    for code in CODES[1:]:
        write(os.path.join(PUB, code, file), frame(make(plain, code), code, name))
urls = ''.join(f'  <url><loc>{url(c, n)}</loc></url>\n' for n in ('', 'comments') for c in CODES)
write(os.path.join(PUB, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls + '</urlset>\n')
print('wrote', len(CODES) - 1, 'languages')
