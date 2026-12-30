/**
 * LBC Sunday — the order of service
 * ─────────────────────────────
 * Set in Worship Studio. Songs, readings, the sermon, the Lord's Table, videos, the logo.
 * WORSHIP_SAVED holds words written once and kept.
 */

window.WORSHIP_SERVICE = [
  {
    "type": "scripture",
    "ref": "Psalm 90:10-17",
    "who": "",
    "version": "NASB",
    "verses": [
      {
        "n": 10,
        "text": "As for the days of our life, they contain seventy years, Or if due to strength, eighty years, Yet their pride is but labor and sorrow; For soon it is gone and we fly away."
      },
      {
        "n": 11,
        "text": "Who understands the power of Your anger And Your fury, according to the fear that is due You?"
      },
      {
        "n": 12,
        "text": "So teach us to number our days, That we may present to You a heart of wisdom."
      },
      {
        "n": 13,
        "text": "Do return, O LORD; how long will it be? And be sorry for Your servants."
      },
      {
        "n": 14,
        "text": "O satisfy us in the morning with Your lovingkindness, That we may sing for joy and be glad all our days."
      },
      {
        "n": 15,
        "text": "Make us glad according to the days You have afflicted us, And the years we have seen evil."
      },
      {
        "n": 16,
        "text": "Let Your work appear to Your servants And Your majesty to their children."
      },
      {
        "n": 17,
        "text": "Let the favor of the Lord our God be upon us; And confirm for us the work of our hands; Yes, confirm the work of our hands."
      }
    ]
  },
  {
    "type": "song",
    "slug": "speak-o-lord",
    "waitsFor": "jKtJVv5ffdw|1alhqu8",
    "waitsRead": false
  },
  {
    "type": "sermon",
    "title": "Discipline Yourself for Godliness",
    "passage": "1 Timothy 4:6-16",
    "thesis": "This morning we will see that godliness requires discipline, and that the faithful shepherd must live and teach well, so that the flock will persevere in Christ.",
    "points": [],
    "from": "45h"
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
    "slug": "o-great-god",
    "waitsFor": "eKQHqUo6qOw|u86xla",
    "waitsRead": false
  },
  {
    "type": "prayer",
    "who": "."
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
window.WORSHIP_FOR = "2026-12-27";
