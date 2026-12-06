/**
 * LBC Sunday — the order of service
 * ─────────────────────────────
 * Set in Worship Studio. Songs, readings, the sermon, the Lord's Table, videos, the logo.
 * WORSHIP_SAVED holds words written once and kept.
 */

window.WORSHIP_SERVICE = [
  {
    "type": "scripture",
    "ref": "Philippians 4:10-20",
    "who": "Dan Alley",
    "version": "NASB",
    "verses": [
      {
        "n": 10,
        "text": "But I rejoiced in the Lord greatly, that now at last you have revived your concern for me; indeed, you were concerned before, but you lacked opportunity."
      },
      {
        "n": 11,
        "text": "Not that I speak from want, for I have learned to be content in whatever circumstances I am."
      },
      {
        "n": 12,
        "text": "I know how to get along with humble means, and I also know how to live in prosperity; in any and every circumstance I have learned the secret of being filled and going hungry, both of having abundance and suffering need."
      },
      {
        "n": 13,
        "text": "I can do all things through Him who strengthens me."
      },
      {
        "n": 14,
        "text": "Nevertheless, you have done well to share with me in my affliction."
      },
      {
        "n": 15,
        "text": "You yourselves also know, Philippians, that at the first preaching of the gospel, after I left Macedonia, no church shared with me in the matter of giving and receiving but you alone;"
      },
      {
        "n": 16,
        "text": "for even in Thessalonica you sent a gift more than once for my needs."
      },
      {
        "n": 17,
        "text": "Not that I seek the gift itself, but I seek for the profit which increases to your account."
      },
      {
        "n": 18,
        "text": "But I have received everything in full and have an abundance; I am amply supplied, having received from Epaphroditus what you have sent, a fragrant aroma, an acceptable sacrifice, well-pleasing to God."
      },
      {
        "n": 19,
        "text": "And my God will supply all your needs according to His riches in glory in Christ Jesus."
      },
      {
        "n": 20,
        "text": "Now to our God and Father be the glory forever and ever. Amen."
      }
    ]
  },
  {
    "type": "song",
    "slug": "to-god-be-the-glory",
    "waitsFor": "0IRrqCCkkFo|4ncoqq",
    "waitsRead": true,
    "waits": [
      {
        "slide": 10,
        "text": "Great things He hath done",
        "until": 140.3,
        "auto": true,
        "from": 133.3
      }
    ]
  },
  {
    "type": "sermon",
    "title": "God-Glorifying, Loving Generosity",
    "passage": "2 Corinthians 8:16-24",
    "thesis": "This morning we’ll see how faithful Christians were trustworthy and generous with God’s money, so that we will glorify Him in our loving, generous grace-giving. BODY",
    "points": [
      "1. The God-Given, Intense Conviction and Care of Titus for the Corinthians and His Working Partnership (16-17, 23a)",
      "2. The Gospel-Fame and Gracious Work of a Christ-Glorifying Messenger of the Church (18-19a, 23b)",
      "3. The God-Glorifying, Man-Pleasing Eagerness and Honor of Paul in Administering Generosity (19b-21)",
      "4. The Well-Tested, Increasing Diligence of a Christ-Glorifying Messenger, Greatly Influenced by the Corinthians (22, 23b)",
      "5. The Commendation of the Corinthians by Paul and His Call for them to Prove Their Loving Generosity (24)",
      "STEWARDSHIP MINISTRY REPORT"
    ],
    "from": "1k88f4",
    "who": "Todd Barnett"
  },
  {
    "type": "words",
    "id": "lords-table"
  },
  {
    "type": "song",
    "slug": "take-my-life-and-let-it-be",
    "waitsFor": "P6XnZ6KFv-g|c3ktre",
    "waitsRead": true,
    "waits": [
      {
        "slide": 1,
        "text": "- Frances Ridley Havergal (1874)",
        "until": 11,
        "intro": true,
        "auto": true,
        "from": 0
      },
      {
        "slide": 3,
        "text": "Let them flow in ceaseless praise.",
        "until": 42.8,
        "auto": true,
        "from": 35.8
      }
    ]
  },
  {
    "type": "song",
    "slug": "may-the-mind-of-christ-my-savior",
    "waitsFor": "Y_ZBhSxWots|phrkd9",
    "waitsRead": true,
    "waits": [
      {
        "slide": 0,
        "text": "May the Mind of Christ My Savior",
        "until": 27.5,
        "intro": true,
        "auto": true,
        "from": 0
      }
    ]
  },
  {
    "type": "prayer",
    "who": "Michael Hooks"
  },
  {
    "type": "song",
    "slug": "the-king-of-glory-psalm-24",
    "after": true,
    "start": 24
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
window.WORSHIP_FOR = "2026-12-06";
