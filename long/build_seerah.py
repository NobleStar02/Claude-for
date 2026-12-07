"""Builds long/seerah.json: the Seerah long-form script (narration + scene directions for seerah_3d).
Edit the text/visuals here, then: python3 long/build_seerah.py

Depiction rule: no actor group ever stands for the Prophet ﷺ, his family or a named companion.
Groups are anonymous crowds, armies, pilgrims, workers. Named people are only heard in narration.
"""
import json, os

MECCANS = ["#e9e2d2", "#d9c9a8", "#c2a57e", "#9c7b58", "#7d5f45", "#b8a58a"]
QURAYSH = ["#7a3b2e", "#5a2f26", "#6b4a3a", "#4a3a32", "#8a5a3a"]
MUSLIMS = ["#efe9dc", "#e4dccb", "#d8ccb3", "#cbbd9f"]
IHRAM = ["#f7f4ee", "#efebe2"]
WRAPS = ["#f4f0e6", "#e8dcc4", "#d9c7a5"]
DARKWRAP = ["#3a2f2a", "#5a4636", "#e8dcc4"]

ch = lambda title, year=None: {"chapter": title, **({"year": year} if year else {})}
G = lambda **k: k  # actor group


def S(text, set_, shot, time=None, cam=None, **kw):
    sc = {"text": text, "set": set_, "cam": {"shot": shot, **(cam or {})}}
    if time: sc["time"] = time
    sc.update(kw)
    return sc


def V(ar, en):
    return {"verse": {"ar": ar, "en": en}}


MK, MD = [39.83, 21.42], [39.61, 24.47]
L = lambda text, ll, **k: {"text": text, "ll": ll, "y": 8, "size": 1.25, "delay": 0.4, **k}

scenes = [
    # ---------------- opening ----------------
    S("Fourteen centuries ago, in a dry valley in the heart of Arabia, a child was born who would change the course of history.",
      "mecca", "aerial", "night", {"orbit": 1.2, "zoom": -0.12}),
    S("He was an orphan. He never learned to read or write. He had no army, and no throne.",
      "mecca", "kaaba_low", "night", {"orbit": 1.5}),
    S("Yet today, about a quarter of humanity — some two billion people — loves him, follows his example, and sends blessings upon him every day.",
      "mecca_free", "kaaba", "dawn", {"dist": 70, "pitch": 24, "orbit": 2},
      actors=[G(n=180, form="circle", r=9, pos=[0, 0], orbit=10, pose="walk", robe=IHRAM, wrap=False, gap=1.0)]),
    S("This is the story of Prophet Muhammad, peace be upon him — the final Messenger of Allah.",
      "map", "wide", None, {"zoom": -0.15}, title=True, labels=[L("Mecca", MK), L("Medina", MD)],
      fx=[{"type": "glow", "ll": MK, "y": 6, "size": 60, "color": "#ffe7a8", "from": 0.1}]),

    # ---------------- 1. Arabia before Islam ----------------
    S("In the sixth century, Arabia lay between two great empires: the Byzantines to the north-west, and the Persians to the north-east.",
      "map", "wide", None, {"zoom": -0.05}, **ch("Arabia Before Islam", "6th century")),
    S("Most of the peninsula was harsh desert. But in its western mountains lay a small city with a great reputation: Mecca.",
      "map", "mecca", None, None, labels=[L("Mecca", MK)], fx=[{"type": "glow", "ll": MK, "y": 6, "size": 30, "from": 0.4}]),
    S("At its centre stood the Kaaba. Muslims believe that Prophet Abraham and his son Ishmael, peace be upon them, raised its foundations as a house for the worship of the One God.",
      "mecca_free", "kaaba", None, {"orbit": 2}),
    S("But over the centuries, idols had filled the sanctuary — about three hundred and sixty of them. Each tribe had its own gods of stone.",
      "mecca", "plaza", None, {"orbit": 1.5},
      actors=[G(n=40, pos=[0, 40], spread=[60, 10], pose=["stand", "point", "dua"], face=[0, 0], robe=MECCANS, wrap=WRAPS)]),
    S("The Arabs were proud of their poetry, their courage and their hospitality. But tribal feuds could last for generations, the weak had almost no one to protect them, and some even buried their newborn daughters alive.",
      "mecca", "street", None, {"yaw": 170, "orbit": 1},
      actors=[G(n=10, form="line", path=[[60, 132], [102, 88]], speed=1.2, pose="walk", robe=MECCANS, wrap=WRAPS, gap=2.2),
              G(n=8, pos=[86, 106], spread=[8, 6], pose=["stand", "point"], face=[80, 110], robe=MECCANS, wrap=WRAPS)]),
    S("Mecca lived on trade. Every winter its caravans travelled south to Yemen, and every summer north to Syria.",
      "desert", "road", None, {"target": [-12, 2, 0], "dist": 50, "yaw": 8, "orbit": 1},
      actors=[G(n=12, kind="camel", form="line", path=[[-20, 6], [80, -6]], speed=2.2, gap=3.2),
              G(n=4, form="line", path=[[-16, 9], [84, -3]], speed=2.2, gap=9, pose="walk", robe=MECCANS, wrap=WRAPS, hold="staff")]),

    # ---------------- 2. Year of the Elephant ----------------
    S("Around the year 570, Abraha, the ruler of Yemen, marched north with a great army — and at least one war elephant. His goal was to destroy the Kaaba.",
      "map", "yemen", None, None, **ch("The Year of the Elephant", "c. 570 CE"),
      labels=[L("Mecca", MK), L("Sana'a", [44.2, 15.35])],
      fx=[{"type": "trail", "ll_path": [[44.2, 15.35], [43.4, 17.6], [42.0, 19.6], [40.6, 20.9], MK], "color": "#a8322a", "y": 6, "width": 4, "dur": 0.8}]),
    S("The Meccans could not fight such an army. They withdrew into the mountains. Their leader, Abdul Muttalib, said: 'The House has a Lord who will protect it.'",
      "mecca", "hills", None, {"target": [-140, 2, -85], "dist": 70, "yaw": 120, "orbit": 1},
      actors=[G(n=26, form="line", path=[[-120, -70], [-160, -95], [-200, -110]], speed=1.3, gap=2.4, pose="walk", robe=MECCANS, wrap=WRAPS),
              G(n=14, kind="sheep", form="line", path=[[-125, -60], [-165, -85], [-200, -100]], speed=1.1, gap=1.6)]),
    S("According to the traditional accounts, when the army was ordered forward, the great elephant knelt down, and would not march toward the Kaaba.",
      "mecca_base", "outskirts", None, {"orbit": 0.6},
      props=[{"type": "elephant", "pos": [15, 505], "path": [[15, 505], [12, 445]], "kneel": 0.62}],
      actors=[G(n=90, form="rows", cols=15, path=[[30, 560], [24, 485]], dur=8, pose="walk", hold="spear", robe=QURAYSH, wrap=DARKWRAP, gap=1.6),
              G(n=12, mount="horse", form="rows", cols=6, path=[[-22, 555], [-20, 480]], dur=8, hold="spear", robe=QURAYSH, wrap=DARKWRAP)]),
    S("Then flocks of birds came, carrying stones of baked clay, and the army was destroyed. The Quran remembers this in Surah al-Fil, the Chapter of the Elephant.",
      "mecca_base", "outskirts", None, {"dist": 110, "pitch": 16, "orbit": 0.8},
      props=[{"type": "elephant", "pos": [12, 445], "kneel": 0}],
      actors=[G(n=90, form="scatter", pos=[18, 485], spread=[60, 34], pose=["walk", "stand"], robe=QURAYSH, wrap=DARKWRAP, hold="spear")],
      fx=[{"type": "birds", "from": [190, 60, 470], "to": [-160, 34, 470], "n": 140, "drop": True, "spread": 80, "size": 3.2}],
      **V("وَأَرْسَلَ عَلَيْهِمْ طَيْرًا أَبَابِيلَ ۝ تَرْمِيهِم بِحِجَارَةٍ مِّن سِجِّيلٍ",
          "“And He sent against them birds in flocks, striking them with stones of baked clay.” — al-Fil 105:3–4")),
    S("In that same year — the Year of the Elephant — a baby boy was born in Mecca, to the clan of Banu Hashim. His grandfather named him Muhammad: the Praised One.",
      "mecca", "wide", "night", {"orbit": 1.2, "zoom": -0.15},
      fx=[{"type": "glow", "at": [66, 96], "y": 5, "size": 26, "color": "#ffd38a", "from": 0.25, "alpha": 0.9}]),

    # ---------------- 3. An orphan in the desert ----------------
    S("His father, Abdullah, had died a few months before he was born.",
      "desert_camp", "wide", "dusk", {"dist": 95, "pitch": 15, "yaw": 200, "orbit": 1}, **ch("An Orphan in the Desert")),
    S("As was the custom of Mecca's noble families, the baby was sent to the desert, to be nursed by a Bedouin woman named Halimah, of the tribe of Banu Saad. There he grew up strong, in the clean air and pure Arabic of the open desert.",
      "desert_camp", "wide", None, {"target": [0, 2, 0], "dist": 70, "pitch": 14, "orbit": 1.2},
      actors=[G(n=30, kind="sheep", pos=[-18, 22], spread=[22, 14]), G(n=6, kind="camel", pos=[24, -10], spread=[18, 10], face=60)]),
    S("When he was six, his mother, Aminah, fell ill and died on the road home from a visit to Yathrib. Two years later, his loving grandfather died too.",
      "desert", "wide", "dusk", {"dist": 58, "pitch": 9, "orbit": 0.6},
      actors=[G(n=3, kind="camel", form="line", path=[[-28, 8], [50, -12]], speed=1.2, gap=3.5)]),
    S("The orphan boy was taken in by his uncle, Abu Talib — a respected man, but not a wealthy one — who loved him like his own son.",
      "mecca", "street", None, {"orbit": 1, "yaw": 160, "dist": 24},
      actors=[G(n=6, form="line", path=[[62, 128], [100, 90]], speed=1.0, pose="walk", robe=MECCANS, wrap=WRAPS, gap=3)]),
    S("As a boy, he herded sheep on the hills around Mecca for a small wage. Later he would say that every prophet sent by Allah had been a shepherd.",
      "mecca", "hills", None, {"dist": 60, "orbit": 1.5}, actors=[G(n=45, kind="sheep", pos=[-170, -105], spread=[30, 22])]),

    # ---------------- 4. Al-Amin ----------------
    S("He grew into a young man known for one quality above all: honesty. The people of Mecca called him al-Amin — the Trustworthy — and left their valuables in his care.",
      "mecca", "street", None, {"orbit": 1}, **ch("Al-Amin: The Trustworthy", "c. 595 CE"),
      actors=[G(n=14, pos=[80, 104], spread=[14, 8], pose=["stand", "point", "stand"], face=[80, 100], robe=MECCANS, wrap=WRAPS),
              G(n=4, kind="camel", pos=[92, 118], spread=[8, 5], face=40)]),
    S("A wealthy and respected merchant, Khadijah, hired him to take her trade caravan north to Syria.",
      "map", "north", None, None, labels=[L("Mecca", MK), L("Busra, Syria", [36.48, 32.52])],
      fx=[{"type": "trail", "ll_path": [MK, [39.3, 23.2], MD, [38.4, 26.6], [36.6, 28.4], [36.1, 30.6], [36.48, 32.52]], "color": "#d9a441", "y": 6, "width": 4}]),
    S("He returned with great profit — and her servant, who travelled with him, told her about his honesty and character on the journey.",
      "desert", "road", None, {"target": [18, 2, 0], "dist": 50, "yaw": 188, "orbit": 1.2},
      actors=[G(n=16, kind="camel", form="line", path=[[40, -8], [-90, 8]], speed=2.2, gap=3.2),
              G(n=5, form="line", path=[[44, -4], [-86, 12]], speed=2.2, gap=10, pose="walk", robe=MECCANS, wrap=WRAPS, hold="staff")]),
    S("Impressed by his integrity, Khadijah proposed marriage. He was twenty-five. Their marriage would last about twenty-five years — a bond of love, loyalty and support.",
      "mecca", "aerial", "dusk", {"orbit": 1}),
    S("When he was thirty-five, the tribe of Quraysh rebuilt the Kaaba. But when it was time to put the sacred Black Stone back into the wall, the clans almost went to war over who would have the honour.",
      "mecca_build", "kaaba", None, {"dist": 60, "orbit": 1.5}, year="c. 605 CE",
      actors=[G(n=10, form="line", path=[[30, 40], [8, 9]], speed=1.0, pose="carry", hold="brick", robe=MECCANS, wrap=WRAPS, gap=2.5),
              G(n=8, pos=[-10, 16], spread=[6, 4], pose=["point", "stand"], face=[8, 16], robe=QURAYSH, wrap=DARKWRAP),
              G(n=8, pos=[8, 16], spread=[6, 4], pose=["point", "stand"], face=[-10, 16], robe=MECCANS, wrap=WRAPS),
              G(n=8, pos=[0, 24], spread=[8, 4], pose=["point", "stand"], face=[0, 15], robe=["#6d7f8f", "#55606b"], wrap=WRAPS)]),
    S("They agreed that the next man to enter the sanctuary would decide. It was al-Amin. He placed the stone on a cloak, asked a leader from each clan to hold its edge, and together they lifted it. Then he set it in place with his own hands.",
      "mecca_build", "kaaba", None, {"target": [0, 1.4, 9], "dist": 11, "pitch": 16, "yaw": 20, "orbit": 2},
      props=[{"type": "cloak", "pos": [0, 9]}],
      actors=[G(n=1, pos=[-1.7, 8.0], pose="hold", face=[0, 9], robe=QURAYSH[0], wrap=DARKWRAP[0]),
              G(n=1, pos=[1.7, 8.0], pose="hold", face=[0, 9], robe=MECCANS[2], wrap=WRAPS[0]),
              G(n=1, pos=[-1.7, 10.0], pose="hold", face=[0, 9], robe="#6d7f8f", wrap=WRAPS[1]),
              G(n=1, pos=[1.7, 10.0], pose="hold", face=[0, 9], robe=MECCANS[4], wrap=WRAPS[2]),
              G(n=24, form="circle", r=6, pos=[0, 9], face=[0, 9], pose="stand", robe=MECCANS + QURAYSH, wrap=WRAPS, gap=1.4)]),

    # ---------------- 5. The Cave of Hira ----------------
    S("As he approached forty, he began to seek solitude. He would climb a mountain outside Mecca — later called Jabal an-Nur, the Mountain of Light — to a small cave named Hira.",
      "hira", "wide", None, {"orbit": 0.8}, **ch("The Cave of Hira", "610 CE")),
    S("There he would spend days and nights in reflection and worship, far from the idols and the noise of the city below.",
      "hira", "view", None, None,
      fx=[{"type": "glow", "at": [-760, 760], "y": 4, "size": 40, "color": "#ffcf7a", "alpha": 0.5},
          {"type": "glow", "at": [-860, 700], "y": 4, "size": 30, "color": "#ffcf7a", "alpha": 0.4}]),
    S("One night in the month of Ramadan, in the year 610, the angel Jibril came to him and said: 'Read!' He replied: 'I am not one who reads.'",
      "hira", "cave", None, None, fx=[{"type": "glow", "at": [-52, 46], "y": 1.6, "size": 9, "from": 0.35}]),
    S("Three times the command came. Then the first words of the Quran were revealed: 'Read, in the name of your Lord who created.'",
      "hira", "summit", None, {"orbit": 0.6},
      fx=[{"type": "glow", "at": [-52, 46], "y": 2, "size": 26, "beam": 5, "from": 0.05}],
      **V("ٱقْرَأْ بِٱسْمِ رَبِّكَ ٱلَّذِى خَلَقَ", "“Read, in the name of your Lord who created.” — al-Alaq 96:1")),
    S("Trembling, he hurried home and said to his wife: 'Cover me, cover me.' Khadijah comforted him: 'By Allah, Allah will never disgrace you. You keep ties with your family, you help the weak, you honour your guests, and you stand by people in hardship.'",
      "mecca", "street_night", "night", {"orbit": 0.8},
      props=[{"type": "house", "pos": [80, 100], "size": [9, 4.5, 8]}],
      fx=[{"type": "glow", "at": [80, 104.6], "y": 1.8, "size": 9, "color": "#ffc46b", "alpha": 0.9}]),
    S("She became the first person to believe in his message. His mission had begun.",
      "mecca", "wide", "dawn", {"orbit": 1.2}),

    # ---------------- 6. The call ----------------
    S("For about three years, the message was shared quietly, with family and close friends. Among the first to believe were his close friend Abu Bakr, his young cousin Ali, and Zayd ibn Harithah.",
      "mecca", "street_night", "night", {"orbit": 0.8}, **ch("The Call", "613 CE"),
      props=[{"type": "house", "pos": [80, 100], "size": [9, 4.5, 8]}],
      fx=[{"type": "glow", "at": [80, 104.6], "y": 1.8, "size": 8, "color": "#ffc46b", "alpha": 0.8}]),
    S("Then came the command to call openly. He climbed the hill of Safa and called out to the clans of Quraysh: 'If I told you that an army was behind this hill, about to attack you, would you believe me?' They said: 'Yes. We have never known you to lie.'",
      "mecca", "safa", None, {"orbit": 0.8},
      actors=[G(id="safa", n=90, pos=[112, 58], spread=[34, 30], pose="stand", face=[150, 40], robe=MECCANS + QURAYSH, wrap=WRAPS + DARKWRAP)]),
    S("'Then I am a warner to you, before a severe punishment.' His message was simple: there is no god but Allah. Worship Him alone. Be truthful, keep your promises, and care for the orphan and the poor.",
      "mecca", "safa", None, {"dist": 60, "yaw": 230, "orbit": 0.8},
      actors=[G(id="safa", n=90, pos=[112, 58], spread=[34, 30], pose=["stand", "point", "stand"], face=[150, 40], robe=MECCANS + QURAYSH, wrap=WRAPS + DARKWRAP)]),

    # ---------------- 7. Persecution ----------------
    S("The leaders of Quraysh saw this as a threat to their idols, their trade, and their power. Mockery soon turned to violence.",
      "mecca", "plaza", None, {"orbit": 1.2}, **ch("Persecution"),
      actors=[G(n=14, pos=[0, 42], spread=[16, 8], pose=["point", "stand"], face=[0, 0], robe=QURAYSH, wrap=DARKWRAP)]),
    S("Bilal, an enslaved man of Abyssinian descent, was laid on the burning sand under the midday sun, with a heavy rock on his chest. He would only repeat: 'Ahad, Ahad' — One, One.",
      "mecca", "hot", None, {"orbit": 2, "zoom": -0.15},
      props=[{"type": "boulder", "pos": [-100, 190], "size": 1.3}],
      fx=[{"type": "glow", "at": [-120, 120], "y": 220, "size": 160, "color": "#fff3c8", "alpha": 0.6}]),
    S("Sumayyah, an elderly woman, was killed for refusing to give up her faith — the first martyr of Islam. Abu Bakr spent much of his wealth freeing persecuted slaves, among them Bilal.",
      "mecca", "kaaba_low", "dusk", {"orbit": 1}),

    # ---------------- 8. Abyssinia ----------------
    S("In the year 615, the Prophet advised a group of believers to seek refuge across the Red Sea, in Abyssinia, where a just Christian king, the Negus, ruled.",
      "map", "redsea", None, None, **ch("Refuge in Abyssinia", "615 CE"),
      labels=[L("Mecca", MK), L("Aksum", [38.72, 14.13])],
      fx=[{"type": "trail", "ll_path": [MK, [39.1, 21.0], [38.4, 19.3], [39.3, 15.9], [38.72, 14.13]], "color": "#d9a441", "y": 6, "width": 4}]),
    S("Small groups of men and women slipped away and crossed the sea. Quraysh sent envoys after them, with gifts for the king, to demand their return.",
      "sea", "open", None, {"orbit": 0.5},
      props=[{"type": "boat", "pos": [0, -300], "path": [[-60, -290], [50, -320]], "y": -2.5}]),
    S("The Negus summoned the Muslims to his court. Their spokesman, Jafar ibn Abi Talib, described how Islam had changed their lives, and recited verses from Surah Maryam, about Mary and Jesus, peace be upon them.",
      "abyssinia", "stelae", None, {"orbit": 1}),
    S("The king wept. He declared that this message and the message of Jesus came from the same source, and he refused to hand them over. The refugees lived safely in his land for years.",
      "abyssinia", "wide", None, {"orbit": 1}),

    # ---------------- 9. Year of Sorrow ----------------
    S("Quraysh then declared a boycott against the Prophet's clan, Banu Hashim, and their allies Banu al-Muttalib. No one was to trade with them, or marry with them. For about three years they lived confined to a narrow valley, at times eating leaves to survive.",
      "valley", "wide", None, {"dist": 115, "orbit": 0.8}, **ch("The Year of Sorrow", "619 CE"),
      actors=[G(n=10, pos=[0, 10], spread=[14, 30], pose=["sit", "sit", "mourn"], face=0, robe=MUSLIMS, wrap=WRAPS)]),
    S("Soon after the boycott ended, the Prophet lost his uncle Abu Talib, his protector — and then his beloved wife, Khadijah. That year became known as the Year of Sorrow.",
      "mecca", "aerial", "dusk", {"orbit": 0.6, "zoom": 0.08}),

    # ---------------- 10. Taif ----------------
    S("Seeking new support, he walked to the town of Taif, in the mountains east of Mecca, to invite its people to Islam.",
      "map", "mecca", None, {"dist": 260}, **ch("The Road to Taif", "619 CE"),
      labels=[L("Mecca", MK), L("Taif", [40.42, 21.27])],
      fx=[{"type": "trail", "ll_path": [MK, [40.1, 21.33], [40.42, 21.27]], "color": "#d9a441", "y": 6, "width": 2.5}]),
    S("Its leaders rejected him harshly, and set the town's youths upon him. They threw stones until his feet were covered in blood.",
      "taif", "wide", None, {"orbit": 0.8}),
    S("Wounded and exhausted, he took shelter in an orchard outside the town, and turned to his Lord in prayer.",
      "taif", "garden", None, {"orbit": 1}),
    S("On his way back, the angel Jibril came with the angel of the mountains, who offered to bring two mountains crashing down upon those who had rejected him. The Prophet refused: 'Rather, I hope that from their descendants, Allah will bring people who worship Him alone, and associate nothing with Him.'",
      "taif", "road", "dusk", {"dist": 140, "pitch": 14, "orbit": 0.8}),

    # ---------------- 11. The Night Journey ----------------
    S("Around this time came a night like no other. The Quran says: 'Exalted is He who took His servant by night from al-Masjid al-Haram to al-Masjid al-Aqsa.'",
      "mecca", "wide", "night", {"orbit": 1}, **ch("The Night Journey", "c. 621 CE"),
      **V("سُبْحَـٰنَ ٱلَّذِىٓ أَسْرَىٰ بِعَبْدِهِۦ لَيْلًا مِّنَ ٱلْمَسْجِدِ ٱلْحَرَامِ إِلَى ٱلْمَسْجِدِ ٱلْأَقْصَا",
          "“Exalted is He who took His servant by night from al-Masjid al-Haram to al-Masjid al-Aqsa.” — al-Isra 17:1")),
    S("In a single night, the Prophet was taken from Mecca to Jerusalem, where he led the earlier prophets in prayer.",
      "map", "north", "night", {"dist": 980},
      labels=[L("Mecca", MK), L("Jerusalem", [35.23, 31.78])],
      fx=[{"type": "streak", "ll_path": [MK, [37.6, 26.5], [35.23, 31.78]], "y": 8, "lift": 70, "width": 2.5, "color": "#fff0c0", "dur": 0.6}]),
    S("From there, he was raised up through the heavens. On this journey, the Miraj, the five daily prayers were made obligatory for the believers.",
      "jerusalem", "ascent", None, None,
      fx=[{"type": "streak", "path": [[0, 12, 0], [20, 300, -20], [-40, 900, 40], [0, 2400, 0]], "width": 3, "dur": 0.75, "color": "#fff0c0"}]),
    S("The next morning, many in Mecca mocked the story. But Abu Bakr said: 'If he said it, then it is true.' From then on, he was called as-Siddiq: the one who affirms the truth.",
      "mecca", "plaza", "dawn", {"orbit": 1},
      actors=[G(n=24, pos=[10, 42], spread=[30, 14], pose=["point", "stand", "stand"], face=[0, 0], robe=MECCANS + QURAYSH, wrap=WRAPS + DARKWRAP)]),

    # ---------------- 12. Hijrah ----------------
    S("Hope came from the north. Pilgrims from the city of Yathrib met the Prophet in secret at Aqabah, near Mina. They accepted Islam, and pledged to protect him as they protected their own families.",
      "mecca", "aqaba", "night", {"orbit": 1.5}, **ch("The Hijrah", "622 CE"),
      actors=[G(n=14, form="circle", r=3.2, pos=[-140, -170], pose="sit", face=[-140, -170], robe=MUSLIMS, wrap=WRAPS, gap=1.3)]),
    S("Quietly, in small groups, the Muslims of Mecca began to leave their homes, and set off for Yathrib.",
      "mecca", "street_night", "night", {"orbit": 0.8},
      actors=[G(n=8, form="line", path=[[90, 98], [86, 114], [80, 134]], speed=1.3, pose="carry", hold="brick", robe=MUSLIMS, wrap=WRAPS, gap=2.6),
              G(n=3, kind="camel", form="line", path=[[94, 94], [90, 110], [84, 130]], speed=1.3, gap=3.4)]),
    S("Quraysh decided to kill him. Young men from every clan would surround his house and strike together, so that no single clan could be blamed. That night, Ali lay down in the Prophet's bed — and the Prophet left the house unseen.",
      "mecca", "street_night", "night", {"target": [80, 2, 100], "dist": 36, "orbit": 1},
      props=[{"type": "house", "pos": [80, 100], "size": [9, 4.5, 8]}],
      actors=[G(n=12, form="circle", r=7.5, pos=[80, 100], pose="stand", hold="sword", face=[80, 104], robe=QURAYSH, wrap=DARKWRAP, gap=3.6)]),
    S("With Abu Bakr, he hid for three nights in the Cave of Thawr, south of Mecca. Quraysh offered a reward of a hundred camels for his capture.",
      "thawr", "wide", None, {"orbit": 0.6}),
    S("The searchers came right up to the mouth of the cave. Abu Bakr whispered his fear. The Prophet replied: 'Do not grieve. Indeed, Allah is with us.'",
      "thawr", "cave", None, {"dist": 26, "orbit": 0.4},
      actors=[G(n=5, form="line", path=[[18, 91], [30, 92], [44, 91]], speed=0.8, gap=2.4, pose="walk", hold="staff", robe=QURAYSH, wrap=DARKWRAP)],
      **V("لَا تَحْزَنْ إِنَّ ٱللَّهَ مَعَنَا", "“Do not grieve; indeed Allah is with us.” — at-Tawbah 9:40")),
    S("When the search died down, they set out with a hired guide, travelling north along a little-used route near the coast.",
      "map", "hejaz", None, None, labels=[L("Mecca", MK), L("Yathrib", MD)],
      fx=[{"type": "trail", "ll_path": [MK, [39.86, 21.33], [39.3, 21.75], [39.0, 22.6], [38.65, 23.4], [39.15, 24.15], MD], "color": "#d9a441", "y": 6, "width": 3, "dur": 0.85}]),
    S("In the year 622, about two weeks after leaving Mecca, they reached Yathrib. Its people poured out to welcome him. The city would become known as Madinat an-Nabi — the City of the Prophet: Medina.",
      "medina_base", "arrival", None, {"orbit": 0.8},
      actors=[G(n=70, pos=[-9, 300], spread=[6, 70], pose=["cheer", "stand", "cheer"], face=90, robe=MUSLIMS, wrap=WRAPS),
              G(n=70, pos=[9, 300], spread=[6, 70], pose=["cheer", "stand", "cheer"], face=-90, robe=MUSLIMS, wrap=WRAPS)]),
    S("This migration — the Hijrah — marks the beginning of the Islamic calendar.",
      "medina_base", "wide", "dusk", {"orbit": 0.8}),

    # ---------------- 13. Building a community ----------------
    S("His first project was a mosque. He worked with his own hands, carrying bricks alongside his companions. Its walls were mud brick, its pillars were palm trunks, and its roof was made of palm leaves.",
      "medina_build", "mosque", None, {"dist": 60, "orbit": 1.5}, **ch("Building a Community", "622 CE"),
      actors=[G(n=12, form="line", path=[[30, 40], [12, 18], [0, 4]], speed=1.0, pose="carry", hold="brick", robe=MUSLIMS, wrap=WRAPS, gap=2.4),
              G(n=10, pos=[0, -10], spread=[28, 14], pose=["dig", "hold", "dig"], hold="shovel", face=0, robe=MUSLIMS, wrap=WRAPS)]),
    S("The mosque became the heart of the city: a place of prayer and learning, a shelter for the poor, and the centre of the community.",
      "medina", "inside", None, {"orbit": 0.4},
      actors=[G(n=48, form="rows", cols=12, pos=[0, -6.5], face=180, pose="pray", robe=MUSLIMS, wrap=WRAPS, gap=1.15, jitter=0)]),
    S("He paired emigrants from Mecca with helpers from Medina as brothers, who shared their homes and their wealth.",
      "medina", "palms", None, {"dist": 50, "orbit": 1},
      actors=[G(n=16, pos=[300, 250], spread=[24, 14], pose=["stand", "point", "stand"], face=[300, 250], robe=MUSLIMS + ["#b8a58a"], wrap=WRAPS)]),
    S("And he agreed a charter with the people of the city, including its Jewish tribes, setting out rights and duties for all, and making Medina one community.",
      "medina", "wide", None, {"orbit": 0.8}),

    # ---------------- 14. Badr ----------------
    S("In the year 624, near the wells of Badr, about three hundred and thirteen Muslims faced a Meccan army of around one thousand.",
      "map", "hejaz", None, None, **ch("The Battle of Badr", "624 CE"),
      labels=[L("Mecca", MK), L("Medina", MD), L("Badr", [38.77, 23.73])],
      fx=[{"type": "trail", "ll_path": [MK, [39.2, 22.4], [38.77, 23.73]], "color": "#a8322a", "y": 6, "width": 3, "dur": 0.6},
          {"type": "trail", "ll_path": [MD, [39.2, 24.1], [38.77, 23.73]], "color": "#e8dcc4", "y": 6, "width": 3, "dur": 0.6}]),
    S("The night before the battle, rain fell. It refreshed the believers and made the sand firm beneath their feet. The Prophet spent the night in prayer.",
      "badr", "wells", "night", {"orbit": 0.8},
      actors=[G(n=50, pos=[0, 20], spread=[50, 26], pose=["sit", "sit", "dua"], face=0, robe=MUSLIMS, wrap=WRAPS)],
      fx=[{"type": "rain", "box": 70}]),
    S("At dawn, the armies met. Against the odds, and by Allah's help, the Muslims won a decisive victory, and many of the leaders of Quraysh were killed.",
      "badr", "front", "dawn", {"dist": 80, "orbit": 1.2},
      actors=[G(n=150, form="rows", cols=30, path=[[0, 30], [0, 8]], dur=6, face=180, pose="fight", hold="sword", robe=MUSLIMS, wrap=WRAPS, gap=1.3),
              G(n=260, form="rows", cols=40, path=[[0, -40], [0, -14]], dur=6, face=0, pose="fight", hold="spear", robe=QURAYSH, wrap=DARKWRAP, gap=1.3),
              G(n=30, mount="horse", form="rows", cols=15, pos=[0, -34], face=0, hold="spear", robe=QURAYSH, wrap=DARKWRAP)]),
    S("The Quran calls that day 'the Day of the Criterion' — the day that separated truth from falsehood.",
      "badr", "wide", None, {"orbit": 1},
      actors=[G(n=150, form="rows", cols=30, pos=[0, 8], face=180, pose=["stand", "dua"], robe=MUSLIMS, wrap=WRAPS, gap=1.3),
              G(n=120, form="scatter", path=[[0, -30], [0, -260]], dur=9, pose="walk", robe=QURAYSH, wrap=DARKWRAP, spread=[70, 40])]),

    # ---------------- 15. Uhud ----------------
    S("A year later, Quraysh returned with about three thousand men. Some seven hundred Muslims met them beneath Mount Uhud, just north of Medina.",
      "uhud", "wide", None, {"orbit": 0.8}, **ch("The Battle of Uhud", "625 CE"),
      actors=[G(n=160, form="rows", cols=32, pos=[60, -230], face=0, pose="stand", hold="spear", robe=MUSLIMS, wrap=WRAPS, gap=1.4),
              G(n=50, form="rows", cols=10, pos=[-120, -121], face=20, hold="bow", robe=MUSLIMS, wrap=WRAPS, gap=1.4),
              G(n=280, form="rows", cols=40, pos=[70, -60], face=180, pose="stand", hold="spear", robe=QURAYSH, wrap=DARKWRAP, gap=1.4),
              G(n=40, mount="horse", form="rows", cols=10, pos=[-60, -40], face=180, hold="spear", robe=QURAYSH, wrap=DARKWRAP)]),
    S("The Prophet placed fifty archers on a small hill, with one firm order: 'Do not leave your position — even if you see us winning, or being killed.'",
      "uhud", "hill", None, {"orbit": 1.2},
      actors=[G(n=50, form="rows", cols=10, pos=[-120, -121], face=20, hold="bow", robe=MUSLIMS, wrap=WRAPS, gap=1.3, jitter=0.15)]),
    S("The Muslims were winning. Seeing the enemy flee, most of the archers came down for the spoils.",
      "uhud", "plain", None, {"target": [-50, 2, -80], "dist": 110, "orbit": 1},
      actors=[G(n=40, form="scatter", path=[[-120, -121], [-60, -80], [10, -40]], dur=9, pose="walk", hold="bow", robe=MUSLIMS, wrap=WRAPS, spread=[14, 10]),
              G(n=10, form="rows", cols=5, pos=[-120, -122], face=20, hold="bow", robe=MUSLIMS, wrap=WRAPS),
              G(n=200, form="scatter", path=[[70, -40], [90, 120]], dur=9, pose="walk", robe=QURAYSH, wrap=DARKWRAP, spread=[60, 30])]),
    S("Khalid ibn al-Walid — then a commander of Quraysh, later one of Islam's great generals — saw the gap. His cavalry swept around the hill, and struck from behind.",
      "uhud", "flank", None, {"target": [-290, 2, -120], "pan": [205, -142], "dist": 140, "pitch": 20, "yaw": 30, "orbit": 0},
      actors=[G(n=40, mount="horse", form="rows", cols=5, path=[[-290, -120], [-270, -240], [-150, -265], [-60, -262]], speed=24, hold="spear", robe=QURAYSH, wrap=DARKWRAP, gap=2.6),
              G(n=10, form="rows", cols=5, pos=[-120, -122], face=20, hold="bow", robe=MUSLIMS, wrap=WRAPS)]),
    S("In the chaos, the Prophet was wounded, and a rumour spread that he had been killed. About seventy Muslims were martyred, among them his uncle Hamzah. The lesson of Uhud was painful, and lasting: discipline and obedience matter most when victory seems certain.",
      "uhud", "plain", "dusk", {"dist": 70, "orbit": 0.5},
      actors=[G(n=60, pos=[0, -60], spread=[40, 20], pose=["mourn", "sit", "dua"], face=180, robe=MUSLIMS, wrap=WRAPS)]),

    # ---------------- 16. The Trench ----------------
    S("In 627, a coalition of about ten thousand fighters — Quraysh and their allied tribes — marched on Medina.",
      "map", "hejaz", None, None, **ch("The Battle of the Trench", "627 CE"),
      labels=[L("Mecca", MK), L("Medina", MD)],
      fx=[{"type": "trail", "ll_path": [MK, [39.3, 22.6], [39.4, 23.8], MD], "color": "#a8322a", "y": 6, "width": 3, "dur": 0.7},
          {"type": "trail", "ll_path": [[42.6, 26.0], [41.0, 25.2], MD], "color": "#a8322a", "y": 6, "width": 3, "dur": 0.7}]),
    S("On the advice of Salman the Persian, the Muslims did something the Arabs had never seen: they dug a deep trench across the open northern side of the city. The Prophet dug alongside them, through cold and hunger.",
      "trench", "trench", None, {"orbit": 1},
      actors=[G(n=30, form="rows", cols=30, pos=[0, -71], face=0, pose="dig", hold="shovel", robe=MUSLIMS, wrap=WRAPS, gap=1.6),
              G(n=16, form="rows", cols=16, pos=[10, -62], face=180, pose="carry", hold="brick", robe=MUSLIMS, wrap=WRAPS, gap=2.2)]),
    S("The great army arrived, and found that it could not cross. For weeks they camped on the other side.",
      "trench", "camp", "dusk", {"orbit": 0.6},
      props=[{"type": "tents", "area": [-380, -620, 380, -260], "n": 140, "seed": 51}]
      + [{"type": "campfire", "pos": [x, z]} for x, z in [(-200, -380), (-40, -420), (120, -360), (260, -470), (-300, -520), (40, -540)]],
      actors=[G(n=120, pos=[0, -300], spread=[220, 40], pose="stand", hold="spear", face=180, robe=QURAYSH, wrap=DARKWRAP),
              G(n=40, mount="horse", pos=[-60, -330], spread=[120, 24], face=180, robe=QURAYSH, wrap=DARKWRAP)]),
    S("Then a bitter, freezing wind swept through their camp at night. It overturned their pots, put out their fires, and tore down their tents. The coalition gave up, and went home.",
      "trench", "camp", "night", {"dist": 200, "orbit": 0.8}, wind=True,
      props=[{"type": "tents", "area": [-380, -620, 380, -260], "n": 140, "seed": 51}]
      + [{"type": "campfire", "pos": [x, z], "out": 0.3 + 0.05 * k} for k, (x, z) in enumerate([(-200, -380), (-40, -420), (120, -360), (260, -470), (-300, -520), (40, -540)])],
      fx=[{"type": "wind", "at": [0, -380], "box": 140, "n": 1100, "speed": 40}],
      **V("فَأَرْسَلْنَا عَلَيْهِمْ رِيحًا وَجُنُودًا لَّمْ تَرَوْهَا", "“So We sent against them a wind, and armies you did not see.” — al-Ahzab 33:9")),

    # ---------------- 17. Hudaybiyyah ----------------
    S("In 628, the Prophet set out for Mecca with about fourteen hundred companions, dressed as pilgrims, to perform the Umrah. Quraysh blocked their way at a place called Hudaybiyyah.",
      "hudaybiyah", "camp", None, {"orbit": 0.8}, **ch("The Treaty of Hudaybiyyah", "628 CE"),
      actors=[G(n=160, pos=[0, 40], spread=[120, 80], pose=["stand", "walk", "sit"], robe=IHRAM, wrap=False),
              G(n=30, kind="camel", pos=[60, -40], spread=[60, 30])]),
    S("Under a tree, his companions pledged to stand by him. Then a treaty was agreed: ten years of peace — and the Muslims would go home this year, and return for the Umrah the next.",
      "hudaybiyah", "tree", None, {"dist": 34, "orbit": 1.2},
      actors=[G(n=70, form="circle", r=5, pos=[0, 0], pose="sit", face=[0, 0], robe=IHRAM, wrap=False, gap=1.2)]),
    S("To many, its terms seemed unfair. But the Quran called it 'a clear victory'. In the two years of peace that followed, more people embraced Islam than ever before.",
      "hudaybiyah", "camp", None, {"dist": 220, "orbit": 0.8},
      actors=[G(n=18, form="line", path=[[0, 60], [0, -160]], speed=2.5, pose="walk", robe=IHRAM, wrap=False, gap=2.4),
              G(n=10, kind="camel", form="line", path=[[6, 56], [6, -170]], speed=2.5, gap=3.4)],
      **V("إِنَّا فَتَحْنَا لَكَ فَتْحًا مُّبِينًا", "“Indeed, We have granted you a clear victory.” — al-Fath 48:1")),

    # ---------------- 18. Conquest of Mecca ----------------
    S("Then allies of Quraysh, aided by Quraysh, attacked a tribe allied to the Muslims, and the treaty was broken. In the year 630, the Prophet marched on Mecca with about ten thousand believers.",
      "map", "hejaz", None, None, **ch("The Conquest of Mecca", "630 CE"),
      labels=[L("Medina", MD), L("Mecca", MK)],
      fx=[{"type": "trail", "ll_path": [MD, [39.3, 23.7], [39.2, 22.6], MK], "color": "#e8dcc4", "y": 6, "width": 4, "dur": 0.8}]),
    S("Mecca surrendered almost without a fight. He entered the city with his head lowered in humility, reciting verses of the Quran.",
      "mecca", "valley_out", None, {"target": [8, 2, 335], "dist": 85, "orbit": 0.6},
      actors=[G(n=120, form="rows", cols=8, path=[[15, 440], [10, 360], [6, 290]], speed=6, pose="walk", robe=MUSLIMS, wrap=WRAPS, gap=1.6, rowGap=1.4),
              G(n=24, mount="camel", form="rows", cols=4, path=[[40, 450], [28, 370], [24, 300]], speed=6, robe=MUSLIMS, wrap=WRAPS),
              G(n=24, mount="horse", form="rows", cols=4, path=[[-12, 450], [-10, 370], [-8, 300]], speed=6, robe=MUSLIMS, wrap=WRAPS)]),
    S("He went to the Kaaba and cleared away the idols, reciting: 'Truth has come, and falsehood has vanished.'",
      "mecca", "kaaba", None, {"dist": 75, "pitch": 20, "orbit": 1.5}, topple=True,
      actors=[G(n=80, pos=[0, -45], spread=[70, 12], pose="stand", face=[0, 0], robe=MUSLIMS, wrap=WRAPS)],
      **V("جَآءَ ٱلْحَقُّ وَزَهَقَ ٱلْبَـٰطِلُ", "“Truth has come, and falsehood has vanished.” — al-Isra 17:81")),
    S("Then he turned to the people who had mocked him, tortured his followers, and fought him for years. According to the well-known account, he asked them what they expected — and then said: 'Go. You are free.'",
      "mecca_free", "plaza", None, {"orbit": 1},
      actors=[G(n=90, pos=[0, 44], spread=[60, 16], pose=["stand", "mourn", "stand"], face=[0, 0], robe=QURAYSH + MECCANS, wrap=DARKWRAP + WRAPS)]),
    S("There was no revenge. And Bilal — the former slave once tortured on the burning sand — climbed onto the Kaaba, and called the adhan: the call to prayer.",
      "mecca_free", "kaaba_low", None, {"orbit": 1.5},
      actors=[G(n=120, form="circle", r=10, pos=[0, 0], orbit=8, pose="walk", robe=MUSLIMS, wrap=WRAPS, gap=1.1)]),

    # ---------------- 19. Farewell pilgrimage ----------------
    S("In the year 632, the Prophet performed his only Hajj after the Hijrah, with a vast crowd of believers — more than a hundred thousand, according to the traditional accounts.",
      "arafat", "wide", None, {"orbit": 0.6}, **ch("The Farewell Pilgrimage", "632 CE"),
      actors=[G(n=700, pos=[0, 120], spread=[520, 300], pose=["stand", "dua", "stand"], face=[0, -150], robe=IHRAM, wrap=False)]),
    S("During this pilgrimage, in what is remembered as his Farewell Sermon, he said: 'O people, your Lord is One, and your father is one. An Arab has no superiority over a non-Arab, nor a non-Arab over an Arab; a white has no superiority over a black, nor a black over a white — except by piety.'",
      "arafat", "crowd", None, {"orbit": 0.8},
      actors=[G(n=420, pos=[0, 70], spread=[120, 90], pose=["stand", "stand", "dua"], face=[0, -150], robe=IHRAM, wrap=False)]),
    S("On the plain of Arafat, he told them that their lives and property were sacred, to treat their women well, and to hold fast to the Book of Allah. Then he asked: 'Have I conveyed the message?' They answered: 'Yes!' He raised his finger toward the sky: 'O Allah, bear witness.'",
      "arafat", "hill", None, {"orbit": 0.5},
      actors=[G(n=600, pos=[0, 40], spread=[300, 160], pose=["dua", "cheer", "stand"], face=[0, -150], robe=IHRAM, wrap=False)]),
    S("That day, a verse was revealed: 'This day I have perfected for you your religion.'",
      "arafat", "wide", "dusk", {"orbit": 0.5},
      actors=[G(n=700, pos=[0, 120], spread=[520, 300], pose=["dua", "stand"], face=[0, -150], robe=IHRAM, wrap=False)],
      **V("ٱلْيَوْمَ أَكْمَلْتُ لَكُمْ دِينَكُمْ", "“This day I have perfected for you your religion.” — al-Ma'idah 5:3")),

    # ---------------- 20. His passing ----------------
    S("A few months later, back in Medina, the Prophet fell ill. On a Monday in the month of Rabi al-Awwal, in the year 632, at the age of sixty-three, Prophet Muhammad, peace be upon him, passed away, in the home of his wife Aisha.",
      "medina", "night", "dusk", {"orbit": 0.4, "zoom": 0.1}, **ch("His Passing", "632 CE")),
    S("The city was stunned. Some refused to believe it. Then Abu Bakr stood and said: 'Whoever worshipped Muhammad — Muhammad has died. But whoever worships Allah — Allah is Ever-Living, and never dies.'",
      "medina", "mosque", "dusk", {"orbit": 0.5},
      actors=[G(n=70, pos=[0, 4], spread=[30, 18], pose=["mourn", "sit", "mourn", "stand"], face=180, robe=MUSLIMS, wrap=WRAPS)],
      **V("وَمَا مُحَمَّدٌ إِلَّا رَسُولٌ قَدْ خَلَتْ مِن قَبْلِهِ ٱلرُّسُلُ", "“Muhammad is not but a messenger; other messengers have passed on before him.” — Al Imran 3:144")),
    S("He left no palace and no fortune. When he died, his armour was pledged to a Jewish man in Medina, for some barley to feed his family. What he left behind was the Quran, and his example.",
      "medina", "wide", "night", {"orbit": 0.5}),

    # ---------------- 21. Legacy ----------------
    S("In twenty-three years, he turned feuding tribes into one community, built on faith, justice and mercy. Within a century, his message had spread from Spain to the borders of China.",
      "map", "wide", "dawn", {"dist": 950, "zoom": -0.04}, **ch("His Legacy")),
    S("Today, fourteen centuries later, the call to prayer that Bilal once raised over the Kaaba is heard somewhere on Earth at every moment of the day.",
      "mecca_free", "kaaba", "night", {"dist": 80, "pitch": 22, "orbit": 2},
      actors=[G(n=220, form="circle", r=9, pos=[0, 0], orbit=10, pose="walk", robe=IHRAM, wrap=False, gap=1.0)]),
    S("The Quran sums up his mission in a single line: 'We have not sent you, except as a mercy to the worlds.' Peace and blessings be upon him.",
      "mecca_free", "aerial", "dawn", {"orbit": 1, "zoom": 0.1},
      **V("وَمَآ أَرْسَلْنَـٰكَ إِلَّا رَحْمَةً لِّلْعَـٰلَمِينَ", "“And We have not sent you, except as a mercy to the worlds.” — al-Anbiya 21:107")),
    S("If this story moved you, share it with someone you love, and subscribe for more stories from Islamic history.",
      "mecca_free", "wide", "dawn", {"orbit": 1}, outro=True),
]

# On-screen life timeline: year at the start of these scenes (linear in between). Shown from the first
# anchor until the "His Legacy" chapter.
TIMELINE_YEARS = {10: 570, 14: 570, 16: 571, 17: 576, 18: 578, 19: 580, 20: 590, 21: 595, 24: 605, 26: 610,
                  32: 613, 35: 614, 38: 615, 42: 616, 43: 619, 48: 621, 52: 622, 63: 623, 64: 624, 68: 625,
                  73: 627, 77: 628, 80: 630, 85: 632, 89: 632}
for i, y in TIMELINE_YEARS.items(): scenes[i]["ty"] = y
END_AT = next(i for i, sc in enumerate(scenes) if sc.get("chapter") == "His Legacy")

script = {
    "id": "seerah-01",
    "timeline": {"from": 570, "to": 632, "end_scene": END_AT,
                 "marks": [[570, "570 · BIRTH"], [610, "610 · REVELATION"], [622, "622 · HIJRAH"], [632, "632"]]},
    "template": "seerah_3d",
    "setfile": "seerah",
    "format": {"w": 1920, "h": 1080, "fps": 24},
    "voice": {"name": "en-GB-RyanNeural", "rate": "-12%"},
    # TTS-only respellings (captions keep the script spelling; one word -> one word)
    "say": {"Jibril": "Jibreel", "Khadijah": "Khadeejah", "Halimah": "Haleemah", "Aminah": "Aaminah",
            "al-Amin": "al-Ameen", "as-Siddiq": "as-Siddeeq", "an-Nur": "an-Noor", "Madinat": "Madeenat",
            "Thawr": "Thowr", "Hudaybiyyah": "Hudaybiya", "Hamzah": "Hamza", "Sumayyah": "Sumaya",
            "Harithah": "Haritha", "Jafar": "Jaafar", "adhan": "adhaan", "Miraj": "Mi'raaj", "Aqabah": "Aqaba"},
    "title": "The Life of Prophet Muhammad ﷺ | Full Story in 3D (Seerah)",
    "description": "The life of Prophet Muhammad, peace be upon him — from the Year of the Elephant to the Farewell Pilgrimage — told with 3D scenes and maps. "
                   "In keeping with Islamic tradition, the Prophet ﷺ, his family and his companions are never depicted.\n\n"
                   "Sources: the Quran; Sahih al-Bukhari and Sahih Muslim; Ibn Ishaq / Ibn Hisham's Sirah; "
                   "Safi-ur-Rahman al-Mubarakpuri, The Sealed Nectar. Where a detail comes only from the traditional "
                   "accounts, the narration says so.\n"
                   "Narration: synthetic voice. Background: instrument-free vocal humming.",
    "tags": ["seerah", "prophet muhammad", "islamic history", "life of the prophet", "hijrah", "battle of badr", "battle of uhud", "mecca", "medina", "islam"],
    "scenes": scenes,
}

if __name__ == "__main__":
    out = os.path.join(os.path.dirname(__file__), "seerah.json")
    json.dump(script, open(out, "w"), indent=1, ensure_ascii=False)
    words = sum(len(s["text"].split()) for s in scenes)
    print(f"{out}: {len(scenes)} scenes, {words} words, {sum(1 for s in scenes if 'chapter' in s)} chapters")
