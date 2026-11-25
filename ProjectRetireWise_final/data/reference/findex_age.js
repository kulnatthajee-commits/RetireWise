// การออมเพื่อเกษียณของคนไทยแยกช่วงอายุ (Findex 2025)
// ที่มา: colab/reference_data/build_findex_reference.py
var RW_FINDEX_AGE = {
 "schema_version": 1,
 "source": "World Bank Global Findex 2025, Thailand individual microdata (fieldwork 2024), THA_2024_FINDEX_v02_M",
 "source_sha256": "61a11ff2f088726e38fc31d910bf749a6d898f5464e930f0f4aa9faa2831498b",
 "n": 1000,
 "weights": "wgt (survey weight); CI = Wilson 95% using Kish effective n; national adults 15+",
 "labels": {
  "saved_old_age": "ออมเพื่อวัยชราในรอบปี",
  "worry_old_age": "กังวลเรื่องเงินใช้ยามชราเป็นอันดับแรก",
  "saved_any": "ออมเงินในรอบปี (ทุกรูปแบบ)",
  "borrowed": "กู้ยืมเงินในรอบปี"
 },
 "definitions": {
  "saved_old_age": "fin17f=1; respondents not asked are counted as not saving for old age, same as the World Bank published indicator",
  "worry_old_age": "fin45=1 (most worrying: money for old age)",
  "saved_any": "saved=1",
  "borrowed": "borrowed=1"
 },
 "national": {
  "saved_old_age": 25.8,
  "worry_old_age": 17.2,
  "saved_any": 63.1,
  "borrowed": 49.1
 },
 "published_check": {
  "saved_old_age": {
   "microdata": 0.2583,
   "published": 0.258
  },
  "worry_old_age": {
   "microdata": 0.1716,
   "published": 0.172
  },
  "saved_any": {
   "microdata": 0.6309,
   "published": 0.631
  },
  "borrowed": {
   "microdata": 0.4909,
   "published": 0.491
  }
 },
 "groups": [
  {
   "age_min": 15,
   "age_max": 24,
   "n": 116,
   "n_effective": 91.6,
   "indicators": {
    "saved_old_age": {
     "percent": 25.1,
     "ci95": [
      17.4,
      34.9
     ]
    },
    "worry_old_age": {
     "percent": 8.3,
     "ci95": [
      4.2,
      15.8
     ]
    },
    "saved_any": {
     "percent": 69.2,
     "ci95": [
      59.1,
      77.7
     ]
    },
    "borrowed": {
     "percent": 48.1,
     "ci95": [
      38.2,
      58.2
     ]
    }
   }
  },
  {
   "age_min": 25,
   "age_max": 34,
   "n": 110,
   "n_effective": 80.4,
   "indicators": {
    "saved_old_age": {
     "percent": 27.5,
     "ci95": [
      18.9,
      38.1
     ]
    },
    "worry_old_age": {
     "percent": 13.5,
     "ci95": [
      7.7,
      22.7
     ]
    },
    "saved_any": {
     "percent": 70.7,
     "ci95": [
      60,
      79.5
     ]
    },
    "borrowed": {
     "percent": 58.1,
     "ci95": [
      47.2,
      68.3
     ]
    }
   }
  },
  {
   "age_min": 35,
   "age_max": 44,
   "n": 138,
   "n_effective": 93.2,
   "indicators": {
    "saved_old_age": {
     "percent": 32.2,
     "ci95": [
      23.6,
      42.3
     ]
    },
    "worry_old_age": {
     "percent": 10.9,
     "ci95": [
      6.1,
      18.9
     ]
    },
    "saved_any": {
     "percent": 69.9,
     "ci95": [
      59.9,
      78.3
     ]
    },
    "borrowed": {
     "percent": 54.1,
     "ci95": [
      44.1,
      63.9
     ]
    }
   }
  },
  {
   "age_min": 45,
   "age_max": 54,
   "n": 204,
   "n_effective": 113.9,
   "indicators": {
    "saved_old_age": {
     "percent": 28.8,
     "ci95": [
      21.3,
      37.7
     ]
    },
    "worry_old_age": {
     "percent": 17.2,
     "ci95": [
      11.4,
      25.2
     ]
    },
    "saved_any": {
     "percent": 68.9,
     "ci95": [
      59.9,
      76.7
     ]
    },
    "borrowed": {
     "percent": 57.6,
     "ci95": [
      48.5,
      66.3
     ]
    }
   }
  },
  {
   "age_min": 55,
   "age_max": 64,
   "n": 205,
   "n_effective": 108.1,
   "indicators": {
    "saved_old_age": {
     "percent": 20,
     "ci95": [
      13.5,
      28.5
     ]
    },
    "worry_old_age": {
     "percent": 33.4,
     "ci95": [
      25.2,
      42.7
     ]
    },
    "saved_any": {
     "percent": 50.8,
     "ci95": [
      41.5,
      60
     ]
    },
    "borrowed": {
     "percent": 40.9,
     "ci95": [
      32.1,
      50.4
     ]
    }
   }
  },
  {
   "age_min": 65,
   "age_max": null,
   "n": 227,
   "n_effective": 97.1,
   "indicators": {
    "saved_old_age": {
     "percent": 15.1,
     "ci95": [
      9.3,
      23.5
     ]
    },
    "worry_old_age": {
     "percent": 28.1,
     "ci95": [
      20.1,
      37.8
     ]
    },
    "saved_any": {
     "percent": 34.8,
     "ci95": [
      26,
      44.7
     ]
    },
    "borrowed": {
     "percent": 23,
     "ci95": [
      15.8,
      32.3
     ]
    }
   }
  }
 ]
};
if (typeof module !== 'undefined') module.exports = RW_FINDEX_AGE;
