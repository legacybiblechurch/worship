/**
 * LBC Sunday — the order of service
 * ─────────────────────────────
 * Set in Worship Studio. Songs, readings, the sermon, the Lord's Table, videos, the logo.
 * WORSHIP_SAVED holds words written once and kept.
 */

window.WORSHIP_SERVICE = [
  {
    "type": "scripture",
    "ref": "Psalm 112:1-9",
    "who": "Michael Hooks",
    "version": "NASB",
    "verses": [
      {
        "n": 1,
        "text": "Praise the LORD! How blessed is the man who fears the LORD, Who greatly delights in His commandments."
      },
      {
        "n": 2,
        "text": "His descendants will be mighty on earth; The generation of the upright will be blessed."
      },
      {
        "n": 3,
        "text": "Wealth and riches are in his house, And his righteousness endures forever."
      },
      {
        "n": 4,
        "text": "Light arises in the darkness for the upright; He is gracious and compassionate and righteous."
      },
      {
        "n": 5,
        "text": "It is well with the man who is gracious and lends; He will maintain his cause in judgment."
      },
      {
        "n": 6,
        "text": "For he will never be shaken; The righteous will be remembered forever."
      },
      {
        "n": 7,
        "text": "He will not fear evil tidings; His heart is steadfast, trusting in the LORD."
      },
      {
        "n": 8,
        "text": "His heart is upheld, he will not fear, Until he looks with satisfaction on his adversaries."
      },
      {
        "n": 9,
        "text": "He has given freely to the poor, His righteousness endures forever; His horn will be exalted in honor."
      }
    ]
  },
  {
    "type": "song",
    "slug": "praise-the-lord-psalm-150",
    "waitsFor": "a4TEcG-cdyo|1yqk8tb",
    "waitsRead": true,
    "waits": [
      {
        "slide": 12,
        "text": "Praise the Lord",
        "until": 130.7,
        "auto": true,
        "from": 119.2
      }
    ]
  },
  {
    "type": "sermon",
    "title": "God Loves a Cheerful Giver",
    "passage": "2 Corinthians 9:1-9",
    "thesis": "This morning we will see that God uses willing hearts to encourage willing hearts, so that we will trust Him and give generously, voluntarily, and cheerfully.",
    "points": [
      "1. God uses giving hearts to stir others to give (1-2).",
      "2. God uses faithful brothers to help fulfill the promise to give (3-5).",
      "3. God generously blesses the generous, voluntary, cheerful giver (6-8).",
      "4. God reproduces His character in the willing giver (9).",
      "STEWARDSHIP MINISTRY REPORT"
    ],
    "from": "em0f1e"
  },
  {
    "type": "picture",
    "title": "",
    "pics": [
      "pictures/2026-12-13-54y8pl-1.jpg",
      "pictures/2026-12-13-54y8pl-2.jpg",
      "pictures/2026-12-13-54y8pl-3.jpg",
      "pictures/2026-12-13-54y8pl-4.jpg",
      "pictures/2026-12-13-54y8pl-5.jpg",
      "pictures/2026-12-13-54y8pl-6.jpg",
      "pictures/2026-12-13-54y8pl-7.jpg",
      "pictures/2026-12-13-54y8pl-8.jpg",
      "pictures/2026-12-13-54y8pl-9.jpg"
    ]
  },
  {
    "type": "words",
    "id": "lords-table"
  },
  {
    "type": "song",
    "slug": "yet-not-i-but-through-christ-in-me",
    "waitsFor": "hwc2d1Xt8gM|1jmp999",
    "waitsRead": false
  },
  {
    "type": "song",
    "slug": "jesus-thank-you",
    "waitsFor": "tHp8eThI2qk|b8h97k",
    "waitsRead": false
  },
  {
    "type": "prayer",
    "who": "Dan Alley"
  },
  {
    "type": "song",
    "slug": "to-god-be-the-glory",
    "after": true
  }
];

window.WORSHIP_SAVED = {
  "lords-table": {
    "title": "The Lord’s Table",
    "lyrics": [
      {
        "label": "",
        "lines": [
          "23 For I received from the Lord that which I also delivered to you, that the Lord Jesus in the night in which He was betrayed took bread;",
          "24 and when He had given thanks, He broke it and said, “This is My body, which is for you; do this in remembrance of Me.”",
          "25 In the same way He took the cup also after supper, saying, “This cup is the new covenant in My blood; do this, as often as you drink it, in remembrance of Me.”",
          "26 For as often as you eat this bread and drink the cup, you proclaim the Lord’s death until He comes."
        ]
      },
      {
        "label": "",
        "lines": [
          "27 Therefore whoever eats the bread or drinks the cup of the Lord in an unworthy manner, shall be guilty of the body and the blood of the Lord.",
          "28 But a man must examine himself, and in so doing he is to eat of the bread and drink of the cup.",
          "29 For he who eats and drinks, eats and drinks judgment to himself if he does not judge the body rightly.",
          "30 For this reason many among you are weak and sick, and a number [s]sleep.",
          "31 But if we judged ourselves rightly, we would not be judged.",
          "32 But when we are judged, we are disciplined by the Lord so that we will not be condemned along with the world."
        ]
      }
    ],
    "ref": "1 Corinthians 11:23-32"
  }
};

// the Sunday this service was set for
window.WORSHIP_FOR = "2026-12-13";
