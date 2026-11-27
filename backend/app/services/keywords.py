"""Keyword/phrase dictionaries for local, rule-based incident extraction.

Kept in a separate module so they are easy to extend. Patterns are matched against
case-folded text with punctuation replaced by spaces (see ``normalize_text``). English is the
best covered; the Hindi and Kannada entries are a small starter set, not a translation engine.
"""
from __future__ import annotations

# symptom code -> regex alternatives (matched on normalized text)
SYMPTOM_PATTERNS: dict[str, list[str]] = {
    "standing_water": [
        r"water (?:is |has been |was )?(?:collect\w*|accumulat\w*|stand\w*|stagnat\w*|pool\w*|stuck)",
        r"water ?logg?\w*",
        r"standing water",
        r"stagnant",
        r"puddles?",
        r"flooded",
        r"water everywhere",
        r"under (?:ankle |knee )?(?:deep )?water",
        r"(?:पानी|जल) ?(?:भर|जमा|ठहर)\w*",
        r"जलभराव",
        r"ನೀರು ನಿಂತ\w*",
        r"ನೀರು ತುಂಬ\w*",
    ],
    "road_flooded": [
        r"(?:road|street|lane|junction|footpath|path) (?:is |was |has been )?(?:flooded|under water|submerged)",
        r"flooded (?:road|street|lane|junction|footpath|path)",
        r"(?:ankle|knee|waist) deep",
        r"water on the (?:road|street|lane)",
        r"सड़क (?:पर )?(?:पानी|जलमग्न)",
        r"ರಸ್ತೆಯಲ್ಲಿ ನೀರು",
    ],
    "unsafe_passage": [
        r"unsafe",
        r"danger\w*",
        r"hazard\w*",
        r"slipp\w*|slipped|fell",
        r"(?:cannot|can not|cant|can't|unable to) (?:pass|cross|walk|get)",
        r"difficult to (?:walk|cross|pass)",
        r"vehicles? (?:stuck|crawl\w*|stall\w*|struggl\w*)",
        r"children (?:are )?avoid\w*",
        r"खतरनाक|खतरा",
    ],
    "slow_drainage": [
        r"slow(?:ly)? (?:to )?(?:drain\w*|clear\w*)",
        r"drain(?:s|age)? (?:is |are )?(?:slow|barely|hardly)",
        r"not (?:draining|going down|flowing)",
        r"water (?:is )?not (?:flowing|going|draining|clearing)",
        r"(?:barely|hardly) (?:taking|draining|clearing)\w*",
        r"not taking (?:any )?water",
        r"takes? (?:hours|long|ages) to (?:drain|clear|go)",
        r"(?:remain|stay|last)s? for hours",
        r"slow drainage",
        r"नाली (?:धीरे|धीमी|नहीं)",
        r"ನಿಧಾನ\w*",
    ],
    "blocked_drain": [
        r"block(?:ed|age|ing)?",
        r"clogg?(?:ed)?",
        r"chok(?:ed|ing|e)",
        r"jammed?",
        r"(?:plastic|garbage|silt|debris|leaves|waste) (?:in|on|over|around|stuck)",
        r"नाली (?:जाम|बंद)|जाम|बंद नाली",
        r"ಕಟ್ಟಿ\w*",
    ],
    "overflowing_inlet": [
        r"overflow\w*",
        r"spill(?:ing|s|ed)? (?:out|over|onto)",
        r"gushing",
        r"bubbl\w* (?:out|up)",
        r"water (?:is )?(?:coming|comes|pouring) out",
        r"ओवरफ्लो|उफन\w*|बह रहा",
        r"ತುಂಬಿ ಹರಿ\w*",
    ],
    "repeated": [
        r"again",
        r"every (?:time|day|rain)",
        r"always",
        r"repeated\w*",
        r"keeps? ",
        r"since (?:yesterday|morning|last|this)",
        r"for (?:days|hours|a week)",
        r"whenever it rains",
        r"फिर से|हर बार",
    ],
    "after_rain": [
        r"after (?:the )?(?:heavy )?rain\w*",
        r"since the rain\w*",
        r"rain(?:ing|ed|fall|s)?",
        r"monsoon",
        r"बारिश|बरसात",
        r"ಮಳೆ\w*",
    ],
}

# Symptoms that describe the drainage condition itself (used for compatibility/agreement).
DRAINAGE_SYMPTOMS = frozenset(
    {"standing_water", "road_flooded", "slow_drainage", "blocked_drain", "overflowing_inlet"}
)

# Terms that lower severity.
MINOR_PATTERNS = [r"small puddle", r"little water", r"slightly", r"a bit of", r"minor", r"a little"]

# Category precedence: first category with a matching symptom wins.
CATEGORY_RULES: list[tuple[str, str]] = [
    ("overflow", "overflowing_inlet"),
    ("blocked_inlet", "blocked_drain"),
    ("waterlogging", "standing_water"),
    ("waterlogging", "road_flooded"),
    ("slow_drainage", "slow_drainage"),
]

# Location phrase patterns: preposition followed by a short noun phrase.
LOCATION_PREPOSITIONS = (
    r"near|outside|opposite|beside|behind|next to|in front of|around|close to|at|by|along|on"
)
LOCATION_STOP_WORDS = (
    r"is|are|was|were|after|since|and|where|again|because|but|which|that|has|have|with|"
    r"for|when|while|during|looks?|keeps?|from|so|it|to"
)

# Local gazetteer for the SYNTHETIC demo ward: alias -> drainage node id.
# This is a demo convenience, not geocoding. The user must still confirm the point.
LANDMARK_ALIASES: dict[str, str] = {
    "market gate": "J-01",
    "vegetable stalls": "J-01",
    "market": "J-01",
    "bus stop": "J-02",
    "temple street": "J-03",
    "temple": "J-03",
    "market road": "J-04",
    "playground": "J-08",
    "school gate": "J-09",
    "school road": "J-07",
    "school": "J-07",
    "lake road": "J-12",
    "lake": "J-12",
    "footbridge": "J-14",
    "pump house": "J-16",
    "canal": "J-17",
    "बस स्टॉप": "J-02",
    "ಬಸ್ ನಿಲ್ದಾಣ": "J-02",
}
