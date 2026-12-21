"""Approximate display anchors and a curated inference from port of registry."""

# EU member states and EEA: major port city coordinates.
# Flags of convenience / open registries: capital or main maritime city.
# Others: capital or largest port.
CENTROIDS = {
    # --- Flags of convenience / open registries ---
    "LR": (6.31, -10.80),    # Monrovia, Liberia
    "MH": (7.09, 171.38),    # Majuro, Marshall Islands
    "PA": (8.95, -79.52),    # Panama City, Panama
    "BS": (25.05, -77.35),   # Nassau, Bahamas
    "AG": (17.12, -61.85),   # St. John's, Antigua and Barbuda
    "BM": (32.29, -64.78),   # Hamilton, Bermuda
    "KY": (19.29, -81.38),   # George Town, Cayman Islands
    "BZ": (17.50, -88.20),   # Belize City, Belize
    "BB": (13.10, -59.61),   # Bridgetown, Barbados
    "GI": (36.14, -5.35),    # Gibraltar
    "IM": (54.15, -4.48),    # Douglas, Isle of Man
    "VU": (-17.73, 168.32),   # Port Vila, Vanuatu (-17.73 S)
    "KM": (-12.23, 44.26),   # Moroni, Comoros
    "KN": (17.30, -62.73),   # Basseterre, St. Kitts and Nevis
    "PW": (7.34, 134.47),    # Ngerulmud, Palau
    "SL": (8.48, -13.23),    # Freetown, Sierra Leone
    "TG": (6.13, 1.22),      # Lomé, Togo
    "TV": (-8.52, 179.20),   # Funafuti, Tuvalu
    "VC": (13.16, -61.23),   # Kingstown, St. Vincent
    "SC": (-4.62, 55.45),    # Victoria, Seychelles
    "GW": (11.86, -15.60),   # Bissau, Guinea-Bissau
    "TZ": (-6.82, 39.28),    # Dar es Salaam, Tanzania
    "CM": (4.05, 9.77),      # Douala, Cameroon (main port)

    # --- EU member states (major port cities) ---
    "MT": (35.90, 14.51),    # Valletta, Malta
    "PT": (38.72, -9.14),    # Lisbon, Portugal
    "NL": (51.91, 4.48),     # Rotterdam, Netherlands
    "CY": (34.67, 33.04),    # Limassol, Cyprus
    "IT": (44.41, 8.93),     # Genoa, Italy
    "GR": (37.95, 23.63),    # Piraeus, Greece
    "DK": (55.68, 12.57),    # Copenhagen, Denmark
    "DE": (53.55, 9.99),     # Hamburg, Germany
    "FR": (43.30, 5.37),     # Marseille, France
    "ES": (36.72, -4.42),    # Málaga / Algeciras area, Spain
    "BE": (51.35, 3.18),     # Zeebrugge, Belgium
    "FI": (60.15, 24.94),    # Helsinki, Finland
    "SE": (57.72, 11.97),    # Gothenburg, Sweden
    "HR": (45.33, 14.44),    # Rijeka, Croatia
    "IE": (51.85, -8.29),    # Cork, Ireland
    "LT": (55.72, 21.13),    # Klaipėda, Lithuania
    "EE": (59.44, 24.75),    # Tallinn, Estonia
    "LV": (56.95, 24.10),    # Riga, Latvia
    "LU": (49.61, 6.13),     # Luxembourg (landlocked, uses for registration)
    "BG": (42.70, 27.92),    # Burgas, Bulgaria (if ever appears)

    # --- EEA / EFTA ---
    "NO": (59.91, 10.75),    # Oslo, Norway
    "FO": (62.01, -6.77),    # Tórshavn, Faroe Islands

    # --- Major Asian registries ---
    "SG": (1.26, 103.84),    # Singapore
    "HK": (22.29, 114.17),   # Hong Kong
    "CN": (31.23, 121.47),   # Shanghai, China
    "JP": (35.44, 139.64),   # Yokohama, Japan
    "KR": (35.10, 129.04),   # Busan, South Korea
    "TW": (25.05, 121.52),   # Taipei/Keelung, Taiwan
    "PH": (14.60, 120.97),   # Manila, Philippines
    "TH": (13.46, 100.60),   # Laem Chabang, Thailand
    "IN": (19.08, 72.88),    # Mumbai, India
    "BD": (22.33, 91.83),    # Chittagong, Bangladesh
    "VN": (10.78, 106.70),   # Ho Chi Minh City, Vietnam
    "ID": (-6.10, 106.87),   # Jakarta, Indonesia

    # --- Middle East / Africa ---
    "TR": (41.01, 28.98),    # Istanbul, Turkey
    "SA": (21.49, 39.19),    # Jeddah, Saudi Arabia
    "KW": (29.37, 47.98),    # Kuwait City, Kuwait
    "EG": (31.20, 29.92),    # Alexandria, Egypt
    "DZ": (36.75, 3.06),     # Algiers, Algeria
    "MA": (33.60, -7.62),    # Casablanca, Morocco
    "TN": (36.81, 10.18),    # Tunis, Tunisia

    # --- Americas ---
    "US": (40.67, -74.04),   # New York/Newark, USA
    "BR": (-23.95, -46.33),  # Santos, Brazil

    "SM": (43.94, 12.45),    # San Marino

    # --- Other European ---
    "GB": (51.45, 0.05),     # Tilbury/London, UK
    "CH": (47.56, 7.59),     # Basel, Switzerland (Rhine port)

    # --- Caribbean / Atlantic dependencies ---
    "CW": (12.11, -68.93),   # Willemstad, Curaçao
    "WF": (-13.28, -176.17), # Mata-Utu, Wallis and Futuna
}

FLAG_STATE_MAP = {
    # Independent maritime administration, https://www.smsr.sm/sm-maritime-security/
    "san marino": {"port": "San Marino", "country": "San Marino", "iso": "SM"},
    # --- Major open registries (flags of convenience) ---
    "monrovia":                 {"port": "Monrovia",      "country": "Liberia",             "iso": "LR"},
    "majuro":                   {"port": "Majuro",        "country": "Marshall Islands",    "iso": "MH"},
    "majuro, marshall islands": {"port": "Majuro",        "country": "Marshall Islands",    "iso": "MH"},
    "panama":                   {"port": "Panama",        "country": "Panama",              "iso": "PA"},
    "panama city":              {"port": "Panama",        "country": "Panama",              "iso": "PA"},
    "valletta":                 {"port": "Valletta",      "country": "Malta",               "iso": "MT"},
    "valetta":                  {"port": "Valletta",      "country": "Malta",               "iso": "MT"},  # common misspelling
    "nassau":                   {"port": "Nassau",        "country": "Bahamas",             "iso": "BS"},
    "basseterre":               {"port": "Basseterre",    "country": "St. Kitts and Nevis", "iso": "KN"},
    "malakal harbor":           {"port": "Malakal Harbor","country": "Palau",               "iso": "PW"},
    "moroni":                   {"port": "Moroni",        "country": "Comoros",             "iso": "KM"},
    "freetown":                 {"port": "Freetown",      "country": "Sierra Leone",        "iso": "SL"},
    "kingstown":                {"port": "Kingstown",     "country": "St. Vincent",         "iso": "VC"},
    "gibraltar":                {"port": "Gibraltar",     "country": "Gibraltar",           "iso": "GI"},
    "george town":              {"port": "George Town",   "country": "Cayman Islands",      "iso": "KY"},
    "georgetown":               {"port": "George Town",   "country": "Cayman Islands",      "iso": "KY"},
    "hamilton":                 {"port": "Hamilton",      "country": "Bermuda",             "iso": "BM"},
    "bridgetown":               {"port": "Bridgetown",    "country": "Barbados",            "iso": "BB"},
    "douglas":                  {"port": "Douglas",       "country": "Isle of Man",         "iso": "IM"},

    # --- Asia-Pacific ---
    "singapore":                {"port": "Singapore",     "country": "Singapore",           "iso": "SG"},
    "hong kong":                {"port": "Hong Kong",     "country": "Hong Kong",           "iso": "HK"},
    "hong kong, china":         {"port": "Hong Kong",     "country": "Hong Kong",           "iso": "HK"},
    "hongkong":                 {"port": "Hong Kong",     "country": "Hong Kong",           "iso": "HK"},
    "tokyo":                    {"port": "Tokyo",         "country": "Japan",               "iso": "JP"},
    "kobe":                     {"port": "Kobe",          "country": "Japan",               "iso": "JP"},
    "manila":                   {"port": "Manila",        "country": "Philippines",         "iso": "PH"},
    "jakarta":                  {"port": "Jakarta",       "country": "Indonesia",           "iso": "ID"},
    "busan":                    {"port": "Busan",         "country": "South Korea",         "iso": "KR"},
    "jeju":                     {"port": "Jeju",          "country": "South Korea",         "iso": "KR"},
    "incheon":                  {"port": "Incheon",       "country": "South Korea",         "iso": "KR"},
    "mumbai":                   {"port": "Mumbai",        "country": "India",               "iso": "IN"},
    "guangzhou":                {"port": "Guangzhou",     "country": "China",               "iso": "CN"},
    "shanghai":                 {"port": "Shanghai",      "country": "China",               "iso": "CN"},
    "bangkok":                  {"port": "Bangkok",       "country": "Thailand",            "iso": "TH"},
    "chattogram":               {"port": "Chattogram",    "country": "Bangladesh",          "iso": "BD"},

    # --- Mediterranean / Southern Europe ---
    "limassol":                 {"port": "Limassol",      "country": "Cyprus",              "iso": "CY"},
    "piraeus":                  {"port": "Piraeus",       "country": "Greece",              "iso": "GR"},
    "chios":                    {"port": "Chios",         "country": "Greece",              "iso": "GR"},
    "athens":                   {"port": "Athens",        "country": "Greece",              "iso": "GR"},
    "istanbul":                 {"port": "Istanbul",      "country": "Turkey",              "iso": "TR"},
    "izmir":                    {"port": "Izmir",         "country": "Turkey",              "iso": "TR"},
    "marseille":                {"port": "Marseille",     "country": "France",              "iso": "FR"},
    "paris":                    {"port": "Paris",         "country": "France",              "iso": "FR"},
    "palermo":                  {"port": "Palermo",       "country": "Italy",               "iso": "IT"},
    "napoli":                   {"port": "Napoli",        "country": "Italy",               "iso": "IT"},
    "naples":                   {"port": "Naples",        "country": "Italy",               "iso": "IT"},
    "catania":                  {"port": "Catania",       "country": "Italy",               "iso": "IT"},
    "genova":                   {"port": "Genova",        "country": "Italy",               "iso": "IT"},
    "genoa":                    {"port": "Genova",        "country": "Italy",               "iso": "IT"},
    "rome":                     {"port": "Rome",          "country": "Italy",               "iso": "IT"},
    "venice":                   {"port": "Venice",        "country": "Italy",               "iso": "IT"},
    "trieste":                  {"port": "Trieste",       "country": "Italy",               "iso": "IT"},
    "cagliari":                 {"port": "Cagliari",      "country": "Italy",               "iso": "IT"},
    "lisbon":                   {"port": "Lisbon",        "country": "Portugal",            "iso": "PT"},
    "madeira":                  {"port": "Madeira",       "country": "Portugal",            "iso": "PT"},
    "funchal":                  {"port": "Funchal",       "country": "Portugal",            "iso": "PT"},
    "santa cruz de tenerife":   {"port": "Santa Cruz de Tenerife", "country": "Spain",      "iso": "ES"},
    "barcelona":                {"port": "Barcelona",     "country": "Spain",               "iso": "ES"},
    "las palmas":               {"port": "Las Palmas",    "country": "Spain",               "iso": "ES"},
    "bilbao":                   {"port": "Bilbao",        "country": "Spain",               "iso": "ES"},

    # --- Northern Europe ---
    "london":                   {"port": "London",        "country": "United Kingdom",      "iso": "GB"},
    "belfast":                  {"port": "Belfast",       "country": "United Kingdom",      "iso": "GB"},
    "norfolk":                  {"port": "Norfolk",       "country": "United Kingdom",      "iso": "GB"},
    "dublin":                   {"port": "Dublin",        "country": "Ireland",             "iso": "IE"},
    "arklow":                   {"port": "Arklow",        "country": "Ireland",             "iso": "IE"},
    "cork":                     {"port": "Cork",          "country": "Ireland",             "iso": "IE"},
    "hamburg":                  {"port": "Hamburg",       "country": "Germany",             "iso": "DE"},
    "bremen":                   {"port": "Bremen",        "country": "Germany",             "iso": "DE"},
    "rostock":                  {"port": "Rostock",       "country": "Germany",             "iso": "DE"},
    "delfzijl":                 {"port": "Delfzijl",      "country": "Netherlands",         "iso": "NL"},
    "amsterdam":                {"port": "Amsterdam",     "country": "Netherlands",         "iso": "NL"},
    "rotterdam":                {"port": "Rotterdam",     "country": "Netherlands",         "iso": "NL"},
    "harlingen":                {"port": "Harlingen",     "country": "Netherlands",         "iso": "NL"},
    "groningen":                {"port": "Groningen",     "country": "Netherlands",         "iso": "NL"},
    "antwerp":                  {"port": "Antwerp",       "country": "Belgium",             "iso": "BE"},

    # --- Scandinavia ---
    "copenhagen":               {"port": "Copenhagen",    "country": "Denmark",             "iso": "DK"},
    "kobenhavn":                {"port": "Copenhagen",    "country": "Denmark",             "iso": "DK"},
    "københavn":                {"port": "Copenhagen",    "country": "Denmark",             "iso": "DK"},
    "hellerup":                 {"port": "Hellerup",      "country": "Denmark",             "iso": "DK"},
    "oslo":                     {"port": "Oslo",          "country": "Norway",              "iso": "NO"},
    "bergen":                   {"port": "Bergen",        "country": "Norway",              "iso": "NO"},
    "stavanger":                {"port": "Stavanger",     "country": "Norway",              "iso": "NO"},
    "tromsø":                   {"port": "Tromsø",        "country": "Norway",              "iso": "NO"},
    "tromso":                   {"port": "Tromsø",        "country": "Norway",              "iso": "NO"},
    "helsinki":                 {"port": "Helsinki",      "country": "Finland",             "iso": "FI"},
    "stockholm":                {"port": "Stockholm",     "country": "Sweden",              "iso": "SE"},
    "gothenburg":               {"port": "Gothenburg",    "country": "Sweden",              "iso": "SE"},
    "donsö":                    {"port": "Donsö",         "country": "Sweden",              "iso": "SE"},
    "donso":                    {"port": "Donsö",         "country": "Sweden",              "iso": "SE"},
    "mariehamn":                {"port": "Mariehamn",     "country": "Finland",             "iso": "FI"},  # Åland Islands
    "tórshavn":                 {"port": "Tórshavn",      "country": "Faroe Islands",       "iso": "FO"},
    "torshavn":                 {"port": "Tórshavn",      "country": "Faroe Islands",       "iso": "FO"},
    "tòrshavn":                 {"port": "Tórshavn",      "country": "Faroe Islands",       "iso": "FO"},

    # --- Baltic ---
    "tallinn":                  {"port": "Tallinn",       "country": "Estonia",             "iso": "EE"},
    "riga":                     {"port": "Riga",          "country": "Latvia",              "iso": "LV"},
    "klaipeda":                 {"port": "Klaipeda",      "country": "Lithuania",           "iso": "LT"},
    "gdynia":                   {"port": "Gdynia",        "country": "Poland",              "iso": "PL"},
    "szczecin":                 {"port": "Szczecin",      "country": "Poland",              "iso": "PL"},

    # --- Middle East ---
    "dammam":                   {"port": "Dammam",        "country": "Saudi Arabia",        "iso": "SA"},
    "jeddah":                   {"port": "Jeddah",        "country": "Saudi Arabia",        "iso": "SA"},
    "dubai":                    {"port": "Dubai",         "country": "UAE",                 "iso": "AE"},

    # --- Antigua variants (common in dataset) ---
    "saint john's":             {"port": "St. John's",    "country": "Antigua and Barbuda", "iso": "AG"},
    "saint-john's":             {"port": "St. John's",    "country": "Antigua and Barbuda", "iso": "AG"},
    "st. john's":               {"port": "St. John's",    "country": "Antigua and Barbuda", "iso": "AG"},
    "st. john´s":               {"port": "St. John's",    "country": "Antigua and Barbuda", "iso": "AG"},
    "st john's":                {"port": "St. John's",    "country": "Antigua and Barbuda", "iso": "AG"},
    "st.john's":                {"port": "St. John's",    "country": "Antigua and Barbuda", "iso": "AG"},
    "st johns":                 {"port": "St. John's",    "country": "Antigua and Barbuda", "iso": "AG"},
    "st.johns":                 {"port": "St. John's",    "country": "Antigua and Barbuda", "iso": "AG"},
    "st. johns":                {"port": "St. John's",    "country": "Antigua and Barbuda", "iso": "AG"},
    "st. john`s":               {"port": "St. John's",    "country": "Antigua and Barbuda", "iso": "AG"},

    # --- Africa / Caribbean / Pacific (open registries and small flags) ---
    "alexandria":               {"port": "Alexandria",    "country": "Egypt",               "iso": "EG"},
    "belize":                   {"port": "Belize",        "country": "Belize",              "iso": "BZ"},
    "belize city":              {"port": "Belize City",   "country": "Belize",              "iso": "BZ"},
    "andros":                   {"port": "Andros",        "country": "Bahamas",             "iso": "BS"},
    "wilmington, de":           {"port": "Wilmington",    "country": "United States",       "iso": "US"},
    "norfolk, va":              {"port": "Norfolk",       "country": "United States",       "iso": "US"},
    "kuwait":                   {"port": "Kuwait",        "country": "Kuwait",              "iso": "KW"},
    "bissau":                   {"port": "Bissau",        "country": "Guinea-Bissau",       "iso": "GW"},
    "charlestown":              {"port": "Charlestown",   "country": "St. Kitts and Nevis", "iso": "KN"},
    "bridge town":              {"port": "Bridgetown",    "country": "Barbados",            "iso": "BB"},
    "bridgetown (bb)":          {"port": "Bridgetown",    "country": "Barbados",            "iso": "BB"},
    "port vila":                {"port": "Port Vila",     "country": "Vanuatu",             "iso": "VU"},
    "mata utu":                 {"port": "Mata Utu",      "country": "Wallis and Futuna",   "iso": "WF"},
    "funafuti":                 {"port": "Funafuti",      "country": "Tuvalu",              "iso": "TV"},
    "port victoria":            {"port": "Port Victoria", "country": "Seychelles",          "iso": "SC"},
    "willemstad":               {"port": "Willemstad",    "country": "Curaçao",             "iso": "CW"},
    "lome":                     {"port": "Lomé",          "country": "Togo",                "iso": "TG"},
    "kribi":                    {"port": "Kribi",         "country": "Cameroon",            "iso": "CM"},
    "zanzibar":                 {"port": "Zanzibar",      "country": "Tanzania",            "iso": "TZ"},
    "rio de janeiro":           {"port": "Rio de Janeiro","country": "Brazil",              "iso": "BR"},
    "nassau, bahamas":          {"port": "Nassau",        "country": "Bahamas",             "iso": "BS"},
    "monrovia, liberia":        {"port": "Monrovia",      "country": "Liberia",             "iso": "LR"},
    "liberia":                  {"port": "Monrovia",      "country": "Liberia",             "iso": "LR"},

    # --- Additional Mediterranean ---
    "valleta":                  {"port": "Valletta",      "country": "Malta",               "iso": "MT"},  # another misspelling
    "malta":                    {"port": "Valletta",      "country": "Malta",               "iso": "MT"},
    "pikis":                    {"port": "Pikis",         "country": "Cyprus",              "iso": "CY"},
    "bari":                     {"port": "Bari",          "country": "Italy",               "iso": "IT"},
    "livorno":                  {"port": "Livorno",       "country": "Italy",               "iso": "IT"},
    "bastia":                   {"port": "Bastia",        "country": "France",              "iso": "FR"},
    "ajaccio":                  {"port": "Ajaccio",       "country": "France",              "iso": "FR"},
    "morlaix":                  {"port": "Morlaix",       "country": "France",              "iso": "FR"},
    "le havre":                 {"port": "Le Havre",      "country": "France",              "iso": "FR"},
    "brando":                   {"port": "Brando",        "country": "France",              "iso": "FR"},
    "la goulette":              {"port": "La Goulette",   "country": "Tunisia",             "iso": "TN"},
    "algiers":                  {"port": "Algiers",       "country": "Algeria",             "iso": "DZ"},
    "oran":                     {"port": "Oran",          "country": "Algeria",             "iso": "DZ"},
    "tanger":                   {"port": "Tangier",       "country": "Morocco",             "iso": "MA"},
    "tangier":                  {"port": "Tangier",       "country": "Morocco",             "iso": "MA"},
    "zadar":                    {"port": "Zadar",         "country": "Croatia",             "iso": "HR"},
    "rijeka":                   {"port": "Rijeka",        "country": "Croatia",             "iso": "HR"},
    "split":                    {"port": "Split",         "country": "Croatia",             "iso": "HR"},
    "i\u0307stanbul":           {"port": "Istanbul",      "country": "Turkey",              "iso": "TR"},
    "i\u0307zmir":              {"port": "Izmir",         "country": "Turkey",              "iso": "TR"},
    "las palmas de gran canaria": {"port": "Las Palmas",  "country": "Spain",               "iso": "ES"},
    "panama, ciudad de":        {"port": "Panama",        "country": "Panama",              "iso": "PA"},
    "luxembourg":               {"port": "Luxembourg",    "country": "Luxembourg",          "iso": "LU"},
    "basel":                    {"port": "Basel",         "country": "Switzerland",         "iso": "CH"},
    "portugal":                 {"port": "Lisbon",        "country": "Portugal",            "iso": "PT"},
    "funchal, madeira":         {"port": "Funchal",       "country": "Portugal",            "iso": "PT"},
    "maderia":                  {"port": "Madeira",       "country": "Portugal",            "iso": "PT"},

    # --- Additional Northern Europe ---
    "heerenveen":               {"port": "Heerenveen",    "country": "Netherlands",         "iso": "NL"},
    "dordrecht":                {"port": "Dordrecht",     "country": "Netherlands",         "iso": "NL"},
    "hoogezand":                {"port": "Hoogezand",     "country": "Netherlands",         "iso": "NL"},
    "hoek van holland":         {"port": "Hoek van Holland", "country": "Netherlands",      "iso": "NL"},
    "sneek":                    {"port": "Sneek",         "country": "Netherlands",         "iso": "NL"},
    "antwerpen":                {"port": "Antwerp",       "country": "Belgium",             "iso": "BE"},
    "cardiff":                  {"port": "Cardiff",       "country": "United Kingdom",      "iso": "GB"},
    "dover":                    {"port": "Dover",         "country": "United Kingdom",      "iso": "GB"},
    "southampton":              {"port": "Southampton",   "country": "United Kingdom",      "iso": "GB"},

    # --- Additional Scandinavia ---
    "haugesund":                {"port": "Haugesund",     "country": "Norway",              "iso": "NO"},
    "arendal":                  {"port": "Arendal",       "country": "Norway",              "iso": "NO"},
    "egersund":                 {"port": "Egersund",      "country": "Norway",              "iso": "NO"},
    "trondheim":                {"port": "Trondheim",     "country": "Norway",              "iso": "NO"},
    "grimstad":                 {"port": "Grimstad",      "country": "Norway",              "iso": "NO"},
    "longyearbyen":             {"port": "Longyearbyen",  "country": "Norway",              "iso": "NO"},
    "horten":                   {"port": "Horten",        "country": "Norway",              "iso": "NO"},
    "fosnavåg":                 {"port": "Fosnavåg",      "country": "Norway",              "iso": "NO"},
    "aalesund":                 {"port": "Ålesund",       "country": "Norway",              "iso": "NO"},
    "tønsberg":                 {"port": "Tønsberg",      "country": "Norway",              "iso": "NO"},
    "svendborg":                {"port": "Svendborg",     "country": "Denmark",             "iso": "DK"},
    "aalborg":                  {"port": "Aalborg",       "country": "Denmark",             "iso": "DK"},
    "skagen":                   {"port": "Skagen",        "country": "Denmark",             "iso": "DK"},
    "herning":                  {"port": "Herning",       "country": "Denmark",             "iso": "DK"},
    "aarhus":                   {"port": "Aarhus",        "country": "Denmark",             "iso": "DK"},
    "skovshoved":               {"port": "Skovshoved",    "country": "Denmark",             "iso": "DK"},
    "dragor":                   {"port": "Dragør",        "country": "Denmark",             "iso": "DK"},
    "roenne":                   {"port": "Rønne",         "country": "Denmark",             "iso": "DK"},
    "marstal":                  {"port": "Marstal",       "country": "Denmark",             "iso": "DK"},
    "vejle":                    {"port": "Vejle",         "country": "Denmark",             "iso": "DK"},
    "roskilde":                 {"port": "Roskilde",      "country": "Denmark",             "iso": "DK"},
    "esbjerg":                  {"port": "Esbjerg",       "country": "Denmark",             "iso": "DK"},
    "frederikshavn":            {"port": "Frederikshavn", "country": "Denmark",             "iso": "DK"},
    "hirtshals":                {"port": "Hirtshals",     "country": "Denmark",             "iso": "DK"},
    "sæby":                     {"port": "Sæby",          "country": "Denmark",             "iso": "DK"},
    "helsingfors":              {"port": "Helsinki",      "country": "Finland",             "iso": "FI"},
    "trelleborg":               {"port": "Trelleborg",    "country": "Sweden",              "iso": "SE"},
    "malmö":                    {"port": "Malmö",         "country": "Sweden",              "iso": "SE"},
    "visby":                    {"port": "Visby",         "country": "Sweden",              "iso": "SE"},
    "sundsvall":                {"port": "Sundsvall",     "country": "Sweden",              "iso": "SE"},
    "åkrehamn":                 {"port": "Åkrehamn",      "country": "Sweden",              "iso": "SE"},
    "göteborg":                 {"port": "Gothenburg",    "country": "Sweden",              "iso": "SE"},

    # --- Additional Asia ---
    "hai kou":                  {"port": "Haikou",        "country": "China",               "iso": "CN"},
    "haikou":                   {"port": "Haikou",        "country": "China",               "iso": "CN"},
    "yangpu china":             {"port": "Yangpu",        "country": "China",               "iso": "CN"},
    "yang pu":                  {"port": "Yangpu",        "country": "China",               "iso": "CN"},
    "yangpu":                   {"port": "Yangpu",        "country": "China",               "iso": "CN"},
    "yang shan china":          {"port": "Yangshan",      "country": "China",               "iso": "CN"},
    "shang hai":                {"port": "Shanghai",      "country": "China",               "iso": "CN"},
    "tianjin":                  {"port": "Tianjin",       "country": "China",               "iso": "CN"},
    "xiamen":                   {"port": "Xiamen",        "country": "China",               "iso": "CN"},
    "hai phong":                {"port": "Hai Phong",     "country": "Vietnam",             "iso": "VN"},
    "sai gon":                  {"port": "Ho Chi Minh City", "country": "Vietnam",          "iso": "VN"},
    "keelung":                  {"port": "Keelung",       "country": "Taiwan",              "iso": "TW"},
    "fukuoka":                  {"port": "Fukuoka",       "country": "Japan",               "iso": "JP"},
    "malakal harbour":          {"port": "Malakal Harbor","country": "Palau",               "iso": "PW"},
    "malakal":                  {"port": "Malakal Harbor","country": "Palau",               "iso": "PW"},
}


def normalize_flag(port_of_registry: str) -> dict:
    """
    Normalize a Port of Registry string to a consistent flag state.
    Returns {"port": str, "country": str, "iso": str} or best-effort if unknown.
    """
    if not isinstance(port_of_registry, str) or port_of_registry.strip() in ("", "-", "N/A"):
        return {"port": "Unknown", "country": "Unknown", "iso": "XX"}

    key = port_of_registry.strip().lower()

    if key in FLAG_STATE_MAP:
        return FLAG_STATE_MAP[key]

    # If not in map, title-case the port name and mark country as needing lookup
    return {
        "port": port_of_registry.strip().title(),
        "country": "Unknown",
        "iso": "XX"
    }
