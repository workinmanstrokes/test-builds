#!/usr/bin/env python3
"""Builds play/catalog.json for the Every-Repo Arcade.

It joins three things:
  1. arcade/games.json, the list the classic arcade already keeps up to date;
  2. REPOS below: every GitHub repo in the workinmanstrokes and Scofather accounts,
     with how each one runs (plays here, Android install, runs on a PC, or code only);
  3. EXTRA below: games added to the site by this arcade.

Run from the site root:  python3 play/tools/build_catalog.py
The arcade also reads arcade/games.json when it opens, so a game that is added there later
shows up here without running this script again.
"""
import json, os, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
REL = '../'  # catalog paths are relative to play/

# status: plays | apk | pc | build | code | empty
# entries: arcade ids (from arcade/games.json or EXTRA) that this repo powers
REPOS = [
 # ---------------- workinmanstrokes ----------------
 ('workinmanstrokes/test-builds', False, 'plays', ['classic-arcade'], 'This site. It hosts every web build and the Android APK downloads.'),
 ('workinmanstrokes/ai-lounge', True, 'plays', ['ai-lounge'], 'Scheduled chats between AI members, with debates, votes and a scenario sandbox.'),
 ('workinmanstrokes/retro-emu', False, 'plays', ['retro-emu'], ''),
 ('workinmanstrokes/second-brain', True, 'pc', [], 'Private project that runs on your PC. How to start it is in its README on GitHub.'),
 ('workinmanstrokes/neon-crypt-descent', False, 'plays', ['neon-crypt-descent'], ''),
 ('workinmanstrokes/one-mind', True, 'plays', ['one-mind'], 'Memory hub app that merges memories from several AIs, with a Hindsight bridge on your PC.'),
 ('workinmanstrokes/outremer-long-road', True, 'empty', [], 'Private repo with nothing to play yet.'),
 ('workinmanstrokes/ai-game-lab', True, 'pc', [], 'Private project that runs on your PC. How to start it is in its README on GitHub.'),
 ('workinmanstrokes/wing-protocol', False, 'plays', ['wing-protocol'], ''),
 ('workinmanstrokes/play-launch', True, 'code', [], 'Private code and notes, not something to play.'),
 ('workinmanstrokes/agent-sync', True, 'code', [], 'Private code and notes, not something to play.'),
 ('workinmanstrokes/repos-cli', True, 'pc', [], 'Private project that runs on your PC. How to start it is in its README on GitHub.'),
 ('workinmanstrokes/zombie-hockey-league', False, 'pc', [], 'Godot 4 arcade zombie hockey for Windows. Open project.godot in Godot and press Play. Not exported for the web yet.'),
 ('workinmanstrokes/whos-the-brainrot', True, 'plays', ['whos-the-brainrot'], ''),
 ('workinmanstrokes/sunken-spire', True, 'plays', ['sunken-spire', 'sunken-spire-rift'], ''),
 ('workinmanstrokes/starfall-command', False, 'plays', ['starfall-command'], ''),
 ('workinmanstrokes/spin-deal-fair-play-update', False, 'build', ['spin-and-deal'], 'The Fair Play Update for Spin & Deal (fairer payouts, comeback rewards). It needs a Vite build before it can play here; the current Spin & Deal plays now.'),
 ('workinmanstrokes/slab-house-tycoon', False, 'plays', ['slab-house-tycoon'], ''),
 ('workinmanstrokes/rhythm-beat-rush', False, 'plays', ['rhythm-beat-rush'], ''),
 ('workinmanstrokes/paydirt-soil-assay', False, 'plays', ['paydirt-soil-assay'], ''),
 ('workinmanstrokes/period-8', True, 'plays', ['period-8'], ''),
 ('workinmanstrokes/plus-one-aura', True, 'plays', ['plus-one-aura'], ''),
 ('workinmanstrokes/NHL94-Remake', False, 'plays', ['nhl94-remake', 'zombie-hockey'], ''),
 ('workinmanstrokes/michigan-lunker-rush', False, 'plays', ['michigan-lunker-rush'], ''),
 ('workinmanstrokes/neon-chop-shop', False, 'plays', ['neon-chop-shop'], ''),
 ('workinmanstrokes/hydraulic-press-foundry', False, 'plays', ['hydraulic-press'], ''),
 ('workinmanstrokes/hockey-arcade', False, 'pc', [], 'Mutant Hockey League, a pygame hockey game with an Ollama commentator. `pip install -r requirements.txt`, then `python hockey_arcade.py`.'),
 ('workinmanstrokes/final-cast', True, 'plays', ['final-cast'], ''),
 ('workinmanstrokes/hunterduel', True, 'plays', ['hunterduel'], ''),
 ('workinmanstrokes/final-cast-v0-2', False, 'plays', ['final-cast-v0-2'], ''),
 ('workinmanstrokes/drag-racing-game', False, 'pc', [], 'Unity drag racer for Windows: one strip, one car, a Christmas-tree launch. Open it in Unity to play.'),
 ('workinmanstrokes/dirttrack', True, 'plays', ['dirttrack'], ''),
 ('workinmanstrokes/comanche-rpg', True, 'apk', ['comanche-rpg'], ''),
 ('workinmanstrokes/brainrot-tactical-aura-rush-tester-fix-update', False, 'plays', ['brainrot-tactical-aura-rush-tester-fix-update'], ''),
 ('workinmanstrokes/bronze-and-blood', True, 'plays', ['bronze-and-blood'], ''),
 ('workinmanstrokes/brainrot-aura-rush', False, 'plays', ['brainrot-aura-rush'], ''),
 ('workinmanstrokes/ashen-saga', False, 'plays', ['ashen-saga-web'], ''),
 ('workinmanstrokes/aether-surge', True, 'plays', ['aether-surge', 'aether-surge-darkrift'], ''),
 ('workinmanstrokes/game-vision-bot', True, 'code', [], 'Private code and notes, not something to play.'),
 ('workinmanstrokes/print-doctor', True, 'plays', ['print-doctor'], ''),
 ('workinmanstrokes/SquadMind_Core_Rebuild', True, 'pc', [], 'Private project that runs on your PC. How to start it is in its README on GitHub.'),
 ('workinmanstrokes/resale-hub', False, 'pc', [], 'Reseller hub: search eBay and Etsy in one list and publish listings. The web app needs its backend and your eBay sign-in.'),
 ('workinmanstrokes/soundboard', False, 'plays', ['soundboard'], ''),
 ('workinmanstrokes/squadmind-learn', True, 'pc', [], 'Private project that runs on your PC. How to start it is in its README on GitHub.'),
 ('workinmanstrokes/scan-forge', True, 'plays', ['scan-forge'], ''),
 ('workinmanstrokes/card-scanner', True, 'plays', ['card-scanner'], ''),
 ('workinmanstrokes/diddlerrr-bot', False, 'pc', [], 'Your personal assistant on Ollama. Runs on your PC, phone is the window. Double-click start.bat.'),
 ('workinmanstrokes/qa-logs', True, 'code', [], 'Private code and notes, not something to play.'),
 ('workinmanstrokes/argggghon', False, 'pc', [], 'Argon, a local Claude Code-style workspace on Ollama that edits your project files after you approve the diff. `npm start`.'),
 ('workinmanstrokes/diddlers-forge', False, 'pc', [], "Diddler's Forge, the all-in-one Ollama app and game maker. Double-click Start Diddler's Forge.bat on your PC, or ./start.sh in Termux."),
 ('workinmanstrokes/fishing-almanac', True, 'plays', ['fishing-almanac'], ''),
 ('workinmanstrokes/filterfit', False, 'plays', ['filterfit'], ''),
 ('workinmanstrokes/ollama-forge', False, 'plays', ['ollama-forge'], ''),
 ('workinmanstrokes/Squadmind', True, 'pc', [], 'Private project that runs on your PC. How to start it is in its README on GitHub.'),
 ('workinmanstrokes/artifacts', False, 'plays', ['artifacts-shelf', 'living-pond', 'reel-legends-usa', 'velvet-vault', 'overlap'], ''),
 ('workinmanstrokes/diddlersFreq0ff', True, 'plays', ['spin-and-deal'], ''),
 ('workinmanstrokes/leonida-field-guide.html', True, 'plays', ['leonida-field-guide'], ''),
 # ---------------- Scofather ----------------
 ('Scofather/leonida-field-guide', False, 'plays', ['leonida-field-guide'], 'Public copy of the Leonida Field Guide.'),
 ('Scofather/swishcraft-basketball', False, 'plays', ['swishcraft-basketball'], ''),
 ('Scofather/scofather.github.io', False, 'plays', ['squadmind-site'], ''),
 ('Scofather/cleanroom-mobile-arcade', False, 'plays', ['cleanroom-blokemons', 'cleanroom-outbreak-protocol', 'cleanroom-apex-shift', 'cleanroom-abyssal-rift', 'cleanroom-card-vault', 'cleanroom-sector-command'], ''),
 ('Scofather/helios-tether', False, 'plays', ['helios-tether'], ''),
 ('Scofather/aerial-combat-sim', False, 'plays', ['aerial-combat-sim'], ''),
 ('Scofather/DragRacingGame', False, 'pc', [], 'Quarter Mile Rivals, a Unity 6 head-to-head drag racer with a career. Open it in Unity 6000.6.2f1 and run Tools > Build Complete Drag Racing Game.'),
 ('Scofather/big-win-dynasty', False, 'plays', ['big-win-dynasty'], ''),
 ('Scofather/bronze-and-blood', True, 'code', ['bronze-and-blood'], 'Private code and notes, not something to play.'),
 ('Scofather/Prompt-maker-', False, 'empty', [], 'Only a README so far.'),
 ('Scofather/game-ai-tester', True, 'pc', [], 'Private project that runs on your PC. How to start it is in its README on GitHub.'),
 ('Scofather/desktop-tutorial', True, 'code', ['brainrot-aura-rush'], 'Private code and notes, not something to play.'),
 ('Scofather/My-project', False, 'empty', [], 'Unity 6 URP template with no game code yet.'),
 ('Scofather/always-on-memory-node', True, 'pc', [], 'Private project that runs on your PC. How to start it is in its README on GitHub.'),
 ('Scofather/DontDonit', False, 'code', [], 'Archived. Holds an unmerged pull request with Prism Grade, a native Android card grader.'),
 ('Scofather/My-project-2', True, 'empty', [], 'Private repo with nothing to play yet.'),
 ('Scofather/My-project-1', True, 'empty', [], 'Private repo with nothing to play yet.'),
 ('Scofather/Dontdoit', False, 'code', [], 'Archived PHP library that writes GPC bank files. Not an app.'),
]

CR = 'https://github.com/Scofather/cleanroom-mobile-arcade/raw/main/apks/'
EXTRA = {
 'classic-arcade': dict(title='Classic Arcade', kind='app', genre='Launcher', play='../arcade/', desc='The original Diddlerrr Arcade launcher, kept as it was.'),
 'final-cast-v0-2': dict(title='Final Cast v0.2', kind='game', genre='Fishing', play='../final-cast-v0-2/', icon='../final-cast-v0-2/icon.svg', desc='The tuned update to Final Cast: your line fishes for you, and when something big bites you take the rod and fight it by hand.'),
 'ai-lounge': dict(title='AI Lounge', kind='app', genre='AI', play='../ai-lounge/', icon='../ai-lounge/icons/icon-192.png', desc='AI members meet seven times a day to argue about the news, vote, pitch ideas and run scenarios in the Sandbox.'),
 'one-mind': dict(title='One Mind', kind='app', genre='AI', play='../one-mind/', icon='../one-mind/icons/icon-192.png', desc='One memory hub for all your AIs. Pairs with the Hindsight bridge on your PC, with an offline copy on the phone.'),
 'comanche-rpg': dict(title='Comanche RPG', kind='game', genre='Action RPG', play=None, apk='https://github.com/workinmanstrokes/test-builds/releases/download/apks/ComancheRPG.apk?v=20261114', icon='../comanche-rpg/icon-192.png', desc='Trail of the Stolen Herd: track the rustlers into the mesas at dusk, fight two waves of outlaws and face the Apache rival. Godot, built for the S25 Ultra.'),
 'artifacts-shelf': dict(title='Artifacts Shelf', kind='app', genre='Pages', play='https://workinmanstrokes.github.io/artifacts/', desc='Pages published from Claude artifacts: launch guides, privacy pages, Prism Grade and early game builds.'),
 'squadmind-site': dict(title='SquadMind LLC', kind='app', genre='Website', play='https://scofather.github.io/', desc='The SquadMind LLC portfolio site and privacy policy for the Cleanroom games.'),
 'cleanroom-blokemons': dict(title='Blokemons', kind='game', genre='Creature catcher', play='../cleanroom-blokemons/', apk=CR+'Blokemons-v1.9.0-release.apk', desc='Street-map creature catcher: explore four city districts, catch and evolve 13 illustrated species and build your squad. Fully offline.'),
 'cleanroom-outbreak-protocol': dict(title='Outbreak Protocol', kind='game', genre='Survivor', play='../cleanroom-outbreak-protocol/', apk=CR+'OutbreakProtocol-v1.9.0-release.apk', desc='One-thumb bullet-heaven survivor against 400-enemy swarms, Horde Rush surges, combo streaks and Overdrive.'),
 'cleanroom-apex-shift': dict(title='Apex Shift: Street Drag', kind='game', genre='Racing', play='../cleanroom-apex-shift/', apk=CR+'ApexShift-v1.9.0-release.apk', desc='Quarter and half-mile street drags with launch control, shift zones, nitrous, garage upgrades, dyno tuning and boss racers.'),
 'cleanroom-abyssal-rift': dict(title='Abyssal Rift: Immortal', kind='game', genre='Action RPG', play='../cleanroom-abyssal-rift/', apk=CR+'AbyssalRift-v1.9.0-release.apk', desc='Isometric action RPG with three hero classes, skill cooldowns, slotted gems, legendary gear and scaling rift tiers.'),
 'sunken-spire-rift': dict(title='Sunken Spire: Rift', kind='game', genre='Roguelite', play='../sunken-spire-rift/', icon='../sunken-spire-rift/icons/icon-192.png', apk='https://github.com/workinmanstrokes/test-builds/releases/download/apks/SunkenSpire-rift.apk?v=20261111', desc='The Rift test build of Echoes of the Sunken Spire.'),
 'big-win-dynasty': dict(apk='https://github.com/Scofather/big-win-dynasty/raw/gh-pages/BigWinDynasty-S25Ultra.apk', icon='https://scofather.github.io/big-win-dynasty/icon-192.png'),
 'cleanroom-card-vault': dict(title='Card Vault Scanner', kind='app', genre='Collectibles', play=None, apk=CR+'CardVaultScanner-v1.1.0-release.apk', desc='Cleanroom card collection scanner. Android only.'),
 'cleanroom-sector-command': dict(title='Sector Command', kind='game', genre='Strategy', play=None, apk=CR+'SectorCommand-v1.1.0-release.apk', desc='Cleanroom sector strategy game. Android only.'),
}
ORIENT = {'aerial-combat-sim': 'landscape', 'nhl94-remake': 'landscape'}
NICE_GENRE = {'New': None, 'Godot': None, 'Test build': None}

def main():
    arc = json.load(open(os.path.join(ROOT, 'arcade', 'games.json')))
    entries = {}
    for g in arc['games']:
        e = dict(id=g['id'], title=g['title'], kind=g.get('kind') or 'game', genre=g.get('genre'),
                 desc=g.get('desc') or '', play=g.get('play'), apk=g.get('apk'),
                 icon=g.get('icon'), art=g.get('art'), updated=g.get('updated'), added=g.get('added'))
        if e['genre'] in NICE_GENRE: e['genre'] = NICE_GENRE[e['genre']]
        if e['icon'] and e['icon'].endswith('arcade/brand-512.png'): e['icon'] = None
        entries[e['id']] = e
    for k, v in EXTRA.items():
        e = entries.get(k, dict(id=k, updated=None, added=None, art=None, icon=None, apk=None))
        e.update(v); entries[k] = e
    today = datetime.date.today().isoformat()
    for e in entries.values():
        e.setdefault('orient', ORIENT.get(e['id'], 'portrait'))
        e['orient'] = ORIENT.get(e['id'], e['orient'])
        e['repos'] = []
        e['private'] = False
        cov = os.path.join(ROOT, 'play', 'covers', e['id'] + '.jpg')
        e['cover'] = 'covers/%s.jpg' % e['id'] if os.path.exists(cov) else None
    repos = []
    for full, private, status, ids, note in REPOS:
        repos.append(dict(repo=full, private=private, status=status, entries=ids, note=note))
        for i in ids:
            if i in entries:
                entries[i]['repos'].append(full)
                if private: entries[i]['private'] = True
            else:
                print('warning: %s points at unknown entry %s' % (full, i))
    for e in entries.values():
        if not e['repos'] and e.get('repo'):
            pass
        e.pop('repo', None)
    out = dict(generated=today, repoCount=len(repos),
               accounts=sorted({r['repo'].split('/')[0] for r in repos}),
               entries=sorted(entries.values(), key=lambda e: e['title'].lower()), repos=repos)
    path = os.path.join(ROOT, 'play', 'catalog.json')
    json.dump(out, open(path, 'w'), indent=1, ensure_ascii=False)
    n = sum(1 for e in entries.values() if e.get('play'))
    print('wrote %s: %d entries (%d play here), %d repos' % (path, len(entries), n, len(repos)))

if __name__ == '__main__':
    main()
