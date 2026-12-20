/**
 * LBC Sunday — the order of service
 * ─────────────────────────────
 * Set in Worship Studio. Songs, readings, the sermon, the Lord's Table, videos, the logo.
 * WORSHIP_SAVED holds words written once and kept.
 */

window.WORSHIP_SERVICE = [
  {
    "type": "scripture",
    "ref": "Deuteronomy 15:7-11",
    "version": "NASB",
    "verses": [
      {
        "n": 7,
        "text": "“If there is a poor man with you, one of your brothers, in any of your towns in your land which the LORD your God is giving you, you shall not harden your heart, nor close your hand from your poor brother;"
      },
      {
        "n": 8,
        "text": "but you shall freely open your hand to him, and shall generously lend him sufficient for his need in whatever he lacks."
      },
      {
        "n": 9,
        "text": "Beware that there is no base thought in your heart, saying, ‘The seventh year, the year of remission, is near,’ and your eye is hostile toward your poor brother, and you give him nothing; then he may cry to the LORD against you, and it will be a sin in you."
      },
      {
        "n": 10,
        "text": "You shall generously give to him, and your heart shall not be grieved when you give to him, because for this thing the LORD your God will bless you in all your work and in all your undertakings."
      },
      {
        "n": 11,
        "text": "For the poor will never cease to be in the land; therefore I command you, saying, ‘You shall freely open your hand to your brother, to your needy and poor in your land.’"
      }
    ],
    "who": "Dan Alley"
  },
  {
    "type": "song",
    "slug": "great-is-thy-faithfulness",
    "waitsFor": "JEJrlhquUKI|18j5vqi",
    "waitsRead": false
  },
  {
    "type": "sermon",
    "title": "The Indescribable Gift",
    "passage": "2 Corinthians 9:10-16",
    "thesis": "This morning we will see that God generously supplies the necessary resources for a life of ministry and increasing spiritual growth to those who obey Him with generosity, so that we will be thankful for Jesus.",
    "points": [
      "1. God’s lavish generosity multiplies righteousness and produces overflowing thanksgiving (10-12).",
      "2. God’s surpassing grace produces His glory in generous obedience to the gospel and a personal affection (13-14).",
      "3. God’s indescribable gift deserves intentional thanksgiving (15).",
      "STEWARDSHIP MINISTRY REPORT"
    ],
    "from": "q7vs4n",
    "who": "Todd Barnett"
  },
  {
    "type": "words",
    "id": "lords-table"
  },
  {
    "type": "song",
    "slug": "thou-who-wast-rich-beyond-all-splendor",
    "waitsFor": "XCkjAjj8kxQ|rs3rt1",
    "waitsRead": false
  },
  {
    "type": "song",
    "slug": "my-worth-is-not-in-what-i-own",
    "waitsFor": "05jKxv8ApuI|1nvs5br",
    "waitsRead": false
  },
  {
    "type": "prayer",
    "who": "Todd Barnett"
  },
  {
    "type": "song",
    "slug": "my-worth-is-not-in-what-i-own",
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
window.WORSHIP_FOR = "2026-12-20";
