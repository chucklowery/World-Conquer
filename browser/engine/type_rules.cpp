// Balance values from RULES.INI, per type (roadmap M7; ADR-0008).
//
// The stock engine compiles cost, strength, speed, armour, weapons,
// prerequisites and owners into udata.cpp, idata.cpp, bdata.cpp and
// aadata.cpp, and reads only [AI], [IQ] and the difficulty sections from
// RULES.INI (rules.cpp). In the browser build this reader applies the
// version 1 keys of ADR-0008 decision 2 on top, once, right after the
// roster (roster.cpp):
//
//   [MTNK], [E1], [PROC]... (engine INI names)
//       Cost, Strength, Armor, Sight, Speed, Primary, Secondary,
//       Prerequisite, TechLevel, Owner; vehicles and aircraft also ROT;
//       buildings also Power, Drain, Capacity.
//   [WEAPON_RIFLE]...   Damage, ROF, Range (cells; stored as leptons).
//   [WARHEAD_SA]...     Spread, Verses (five percentages, armour order).
//   [GoodGuy], [BadGuy] FirePower, Groundspeed, Airspeed, Armor, ROF, Cost,
//                       BuildTime (multiplied with the difficulty biases by
//                       HouseClass::Assign_Handicap).
//
// Every value it applies is read back from the type object and logged
// (`[browser-event] rules key=SECTION.Key value=...`), then
// `[browser-event] rules applied=N`. Anything it cannot apply logs
// `[browser-event] rules-error section=... key=... reason=...`, which fails
// every CI match job. The pack build validates the same file first
// (tools/content/rules.js), including unknown sections, which the engine's
// INI class cannot list.
//
// Owner= is applied by Browser_Apply_Rule_Owners(), which roster.cpp calls
// after every roster switch (ADR-0008 addendum, 2026-12-03).
#ifdef WC_TYPE_RULES
#include "type_rules.h"
#include "roster.h"
#include "common/paths.h"
#include "common/rawfile.h"
#include "tiberiandawn/function.h"

#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>

#ifdef WC_TYPE_RULES_DUMP
void Browser_Dump_Type_Rules();
#endif

namespace
{
    const char* const WeaponNames[WEAPON_COUNT] = {
        "WEAPON_RIFLE",         "WEAPON_CHAIN_GUN",    "WEAPON_PISTOL",      "WEAPON_M16",          "WEAPON_DRAGON",
        "WEAPON_FLAMETHROWER",  "WEAPON_FLAME_TONGUE", "WEAPON_CHEMSPRAY",   "WEAPON_GRENADE",      "WEAPON_75MM",
        "WEAPON_105MM",         "WEAPON_120MM",        "WEAPON_TURRET_GUN",  "WEAPON_MAMMOTH_TUSK", "WEAPON_MLRS",
        "WEAPON_155MM",         "WEAPON_M60MG",        "WEAPON_TOMAHAWK",    "WEAPON_TOW_TWO",      "WEAPON_NAPALM",
        "WEAPON_OBELISK_LASER", "WEAPON_NIKE",         "WEAPON_HONEST_JOHN", "WEAPON_STEG",         "WEAPON_TREX",
    };
    const char* const WarheadNames[WARHEAD_COUNT] = {
        "WARHEAD_SA",
        "WARHEAD_HE",
        "WARHEAD_AP",
        "WARHEAD_FIRE",
        "WARHEAD_LASER",
        "WARHEAD_PB",
        "WARHEAD_FIST",
        "WARHEAD_FOOT",
        "WARHEAD_HOLLOW_POINT",
        "WARHEAD_SPORE",
        "WARHEAD_HEADBUTT",
        "WARHEAD_FEEDME",
    };
    const char* const ArmorNames[ARMOR_COUNT] = {"none", "wood", "aluminum", "steel", "concrete"};

    // TechnoTypeClass::Pre holds one bit per building type, in an int.
    const int PREREQUISITE_BITS = 32;

    int Applied = 0;
    int Errors = 0;

    // Owner= values, applied after every roster switch.
    struct OwnerRule
    {
        TechnoTypeClass* Type;
        unsigned short Owners; // HOUSEF_GOOD and/or HOUSEF_BAD
    };
    std::vector<OwnerRule> OwnerRules;

    void Error(const char* section, const char* key, const char* reason)
    {
        std::printf("[browser-event] rules-error section=%s key=%s reason=%s\n", section, key ? key : "-", reason);
        std::fflush(stdout);
        Errors++;
    }

    void Log(const char* section, const char* key, const std::string& value)
    {
        std::printf("[browser-event] rules key=%s.%s value=%s\n", section, key, value.c_str());
        Applied++;
    }

    std::string Str(long v)
    {
        char b[32];
        std::snprintf(b, sizeof(b), "%ld", v);
        return b;
    }

    std::string Num(double v)
    {
        char b[32];
        std::snprintf(b, sizeof(b), "%.4g", v);
        return b;
    }

    std::string Trim(const char* s)
    {
        std::string out(s);
        size_t a = out.find_first_not_of(" \t");
        size_t z = out.find_last_not_of(" \t");
        return a == std::string::npos ? std::string() : out.substr(a, z - a + 1);
    }

    std::vector<std::string> Split(const std::string& s)
    {
        std::vector<std::string> out;
        size_t start = 0;
        while (start <= s.size()) {
            size_t comma = s.find(',', start);
            if (comma == std::string::npos)
                comma = s.size();
            std::string part = Trim(s.substr(start, comma - start).c_str());
            if (!part.empty())
                out.push_back(part);
            start = comma + 1;
        }
        return out;
    }

    bool Same(const std::string& a, const char* b)
    {
        return strcasecmp(a.c_str(), b) == 0;
    }

    // An integer in [lo, hi]; false (and an error) otherwise.
    bool Get_Int(CCINIClass& ini, const char* section, const char* key, long lo, long hi, long& out)
    {
        char buffer[64];
        ini.Get_String(section, key, "", buffer, sizeof(buffer));
        std::string text = Trim(buffer);
        char* end = nullptr;
        long value = std::strtol(text.c_str(), &end, 10);
        if (text.empty() || *end != '\0') {
            Error(section, key, "not-an-integer");
            return false;
        }
        if (value < lo || value > hi) {
            Error(section, key, "out-of-range");
            return false;
        }
        out = value;
        return true;
    }

    // A decimal number (a trailing % is allowed and ignored) in [lo, hi].
    bool Get_Number(const char* section, const char* key, std::string text, double lo, double hi, double& out)
    {
        text = Trim(text.c_str());
        if (!text.empty() && text.back() == '%')
            text.pop_back();
        char* end = nullptr;
        double value = std::strtod(text.c_str(), &end);
        if (text.empty() || *end != '\0') {
            Error(section, key, "not-a-number");
            return false;
        }
        if (value < lo || value > hi) {
            Error(section, key, "out-of-range");
            return false;
        }
        out = value;
        return true;
    }

    std::string Get_Text(CCINIClass& ini, const char* section, const char* key)
    {
        char buffer[256];
        ini.Get_String(section, key, "", buffer, sizeof(buffer));
        return Trim(buffer);
    }

    int Weapon_From_Name(const std::string& name)
    {
        if (Same(name, "none"))
            return WEAPON_NONE;
        for (int i = 0; i < WEAPON_COUNT; i++)
            if (Same(name, WeaponNames[i]))
                return i;
        return -2;
    }

    const char* Weapon_Name(WeaponType w)
    {
        return w == WEAPON_NONE ? "none" : WeaponNames[w];
    }

    std::string Owner_Text(unsigned short ownable)
    {
        std::string out;
        if (ownable & HOUSEF_GOOD)
            out = "GoodGuy";
        if (ownable & HOUSEF_BAD)
            out += out.empty() ? "BadGuy" : ",BadGuy";
        return out.empty() ? "none" : out;
    }

    std::string Prerequisite_Text(long pre)
    {
        std::string out;
        // Pre is a 32-bit field of STRUCTF_ bits: only the first 32
        // building types can be prerequisites.
        for (int s = 0; s < STRUCT_COUNT && s < PREREQUISITE_BITS; s++) {
            if (pre & (1L << s)) {
                if (!out.empty())
                    out += ",";
                out += BuildingTypeClass::As_Reference((StructType)s).IniName;
            }
        }
        return out.empty() ? "none" : out;
    }

    // Is this key allowed in a type section of this kind?
    bool Type_Key(const char* key, RTTIType rtti)
    {
        static const char* const common[] = {"Cost",
                                             "Strength",
                                             "Armor",
                                             "Sight",
                                             "Speed",
                                             "Primary",
                                             "Secondary",
                                             "Prerequisite",
                                             "TechLevel",
                                             "Owner"};
        for (const char* k : common)
            if (!strcasecmp(key, k))
                return true;
        if ((rtti == RTTI_UNITTYPE || rtti == RTTI_AIRCRAFTTYPE) && !strcasecmp(key, "ROT"))
            return true;
        if (rtti == RTTI_BUILDINGTYPE
            && (!strcasecmp(key, "Power") || !strcasecmp(key, "Drain") || !strcasecmp(key, "Capacity")))
            return true;
        return false;
    }

    void Apply_Type(CCINIClass& ini, TechnoTypeClass& t)
    {
        const char* section = t.IniName;
        if (!ini.Is_Present(section))
            return;
        const RTTIType rtti = t.What_Am_I();
        for (int i = 0; i < ini.Entry_Count(section); i++) {
            const char* key = ini.Get_Entry(section, i);
            if (!Type_Key(key, rtti))
                Error(section, key, "unknown-key");
        }

        long v;
        if (ini.Is_Present(section, "Cost") && Get_Int(ini, section, "Cost", 0, 32767, v)) {
            t.Cost = (int)v;
            Log(section, "Cost", Str(t.Cost));
        }
        if (ini.Is_Present(section, "Strength") && Get_Int(ini, section, "Strength", 1, 65535, v)) {
            t.MaxStrength = (unsigned short)v;
            Log(section, "Strength", Str(t.MaxStrength));
        }
        if (ini.Is_Present(section, "Armor")) {
            std::string text = Get_Text(ini, section, "Armor");
            int armor = -1;
            for (int a = 0; a < ARMOR_COUNT; a++)
                if (Same(text, ArmorNames[a]))
                    armor = a;
            if (armor < 0) {
                Error(section, "Armor", "unknown-armor");
            } else {
                t.Armor = (ArmorType)armor;
                Log(section, "Armor", ArmorNames[t.Armor]);
            }
        }
        if (ini.Is_Present(section, "Sight") && Get_Int(ini, section, "Sight", 0, 255, v)) {
            t.SightRange = (int)v;
            Log(section, "Sight", Str(t.SightRange));
        }
        if (ini.Is_Present(section, "Speed") && Get_Int(ini, section, "Speed", 0, 255, v)) {
            t.MaxSpeed = (MPHType)v;
            Log(section, "Speed", Str((int)t.MaxSpeed));
        }
        static const char* const slots[] = {"Primary", "Secondary"};
        for (int slot = 0; slot < 2; slot++) {
            const char* key = slots[slot];
            if (!ini.Is_Present(section, key))
                continue;
            int w = Weapon_From_Name(Get_Text(ini, section, key));
            if (w == -2) {
                Error(section, key, "unknown-weapon");
                continue;
            }
            WeaponType& field = slot == 0 ? t.Primary : t.Secondary;
            field = (WeaponType)w;
            Log(section, key, Weapon_Name(field));
        }
        if (ini.Is_Present(section, "Prerequisite")) {
            std::string text = Get_Text(ini, section, "Prerequisite");
            long pre = 0;
            bool ok = true;
            if (!Same(text, "none")) {
                for (const std::string& name : Split(text)) {
                    StructType s = BuildingTypeClass::From_Name(name.c_str());
                    if (s == STRUCT_NONE) {
                        Error(section, "Prerequisite", "unknown-building");
                        ok = false;
                    } else if (s >= PREREQUISITE_BITS) {
                        Error(section, "Prerequisite", "not-a-prerequisite-building");
                        ok = false;
                    } else {
                        pre |= 1L << s;
                    }
                }
            }
            if (ok) {
                t.Pre = (int)pre;
                Log(section, "Prerequisite", Prerequisite_Text(t.Pre));
            }
        }
        if (ini.Is_Present(section, "TechLevel") && Get_Int(ini, section, "TechLevel", 0, 255, v)) {
            t.Level = (unsigned char)v;
            Log(section, "TechLevel", Str(t.Level));
        }
        if (ini.Is_Present(section, "Owner")) {
            unsigned short owners = 0;
            bool ok = true;
            for (const std::string& name : Split(Get_Text(ini, section, "Owner"))) {
                if (Same(name, "GoodGuy"))
                    owners |= HOUSEF_GOOD;
                else if (Same(name, "BadGuy"))
                    owners |= HOUSEF_BAD;
                else
                    ok = false;
            }
            if (!ok || !owners) {
                Error(section, "Owner", "unknown-house");
            } else {
                // Applied after every roster switch; the read-back is logged
                // there from the type object.
                OwnerRules.push_back({&t, owners});
            }
        }
        if (rtti == RTTI_UNITTYPE || rtti == RTTI_AIRCRAFTTYPE) {
            if (ini.Is_Present(section, "ROT") && Get_Int(ini, section, "ROT", 0, 255, v)) {
                unsigned char& rot =
                    rtti == RTTI_UNITTYPE ? static_cast<UnitTypeClass&>(t).ROT : static_cast<AircraftTypeClass&>(t).ROT;
                rot = (unsigned char)v;
                Log(section, "ROT", Str(rot));
            }
        }
        if (rtti == RTTI_BUILDINGTYPE) {
            BuildingTypeClass& b = static_cast<BuildingTypeClass&>(t);
            if (ini.Is_Present(section, "Power") && Get_Int(ini, section, "Power", 0, 32767, v)) {
                b.Power = (int)v;
                Log(section, "Power", Str(b.Power));
            }
            if (ini.Is_Present(section, "Drain") && Get_Int(ini, section, "Drain", 0, 32767, v)) {
                b.Drain = (int)v;
                Log(section, "Drain", Str(b.Drain));
            }
            if (ini.Is_Present(section, "Capacity") && Get_Int(ini, section, "Capacity", 0, 65535, v)) {
                b.Capacity = (unsigned)v;
                Log(section, "Capacity", Str((long)b.Capacity));
            }
        }
    }

    void Apply_Weapons(CCINIClass& ini)
    {
        for (int i = 0; i < WEAPON_COUNT; i++) {
            const char* section = WeaponNames[i];
            if (!ini.Is_Present(section))
                continue;
            WeaponTypeClass& w = Weapons[i];
            for (int e = 0; e < ini.Entry_Count(section); e++) {
                const char* key = ini.Get_Entry(section, e);
                if (strcasecmp(key, "Damage") && strcasecmp(key, "ROF") && strcasecmp(key, "Range"))
                    Error(section, key, "unknown-key");
            }
            long v;
            if (ini.Is_Present(section, "Damage") && Get_Int(ini, section, "Damage", 0, 255, v)) {
                w.Attack = (unsigned char)v;
                Log(section, "Damage", Str(w.Attack));
            }
            if (ini.Is_Present(section, "ROF") && Get_Int(ini, section, "ROF", 0, 255, v)) {
                w.ROF = (unsigned char)v;
                Log(section, "ROF", Str(w.ROF));
            }
            double cells;
            if (ini.Is_Present(section, "Range")
                && Get_Number(section, "Range", Get_Text(ini, section, "Range"), 0, 40, cells)) {
                w.Range = (int)std::lround(cells * CELL_LEPTON_W);
                Log(section, "Range", Num(w.Range / (double)CELL_LEPTON_W));
            }
        }
    }

    void Apply_Warheads(CCINIClass& ini)
    {
        for (int i = 0; i < WARHEAD_COUNT; i++) {
            const char* section = WarheadNames[i];
            if (!ini.Is_Present(section))
                continue;
            WarheadTypeClass& h = Warheads[i];
            for (int e = 0; e < ini.Entry_Count(section); e++) {
                const char* key = ini.Get_Entry(section, e);
                if (strcasecmp(key, "Spread") && strcasecmp(key, "Verses"))
                    Error(section, key, "unknown-key");
            }
            long v;
            if (ini.Is_Present(section, "Spread") && Get_Int(ini, section, "Spread", 0, 255, v)) {
                h.SpreadFactor = (int)v;
                Log(section, "Spread", Str(h.SpreadFactor));
            }
            if (ini.Is_Present(section, "Verses")) {
                std::vector<std::string> parts = Split(Get_Text(ini, section, "Verses"));
                if (parts.size() != ARMOR_COUNT) {
                    Error(section, "Verses", "need-five-values");
                    continue;
                }
                unsigned values[ARMOR_COUNT];
                bool ok = true;
                for (int a = 0; a < ARMOR_COUNT && ok; a++) {
                    double pct;
                    ok = Get_Number(section, "Verses", parts[a], 0, 400, pct);
                    values[a] = (unsigned)std::lround(pct * 256 / 100);
                }
                if (!ok)
                    continue;
                std::string text;
                for (int a = 0; a < ARMOR_COUNT; a++) {
                    h.Modifier[a] = values[a];
                    text += (a ? "," : "") + Num(h.Modifier[a] * 100.0 / 256) + "%";
                }
                Log(section, "Verses", text);
            }
        }
    }

    void Apply_House(CCINIClass& ini, HousesType house)
    {
        HouseTypeClass& h = const_cast<HouseTypeClass&>(HouseTypeClass::As_Reference(house));
        const char* section = h.IniName;
        if (!ini.Is_Present(section))
            return;
        struct Bias
        {
            const char* Key;
            fixed* Field;
        } biases[] = {{"FirePower", &h.FirepowerBias},
                      {"Groundspeed", &h.GroundspeedBias},
                      {"Airspeed", &h.AirspeedBias},
                      {"Armor", &h.ArmorBias},
                      {"ROF", &h.ROFBias},
                      {"Cost", &h.CostBias},
                      {"BuildTime", &h.BuildSpeedBias}};
        for (int e = 0; e < ini.Entry_Count(section); e++) {
            const char* key = ini.Get_Entry(section, e);
            bool known = false;
            for (const Bias& b : biases)
                known |= !strcasecmp(key, b.Key);
            if (!known)
                Error(section, key, "unknown-key");
        }
        for (const Bias& b : biases) {
            double value;
            if (ini.Is_Present(section, b.Key)
                && Get_Number(section, b.Key, Get_Text(ini, section, b.Key), 0.01, 10, value)) {
                *b.Field = fixed((float)value);
                // fixed * int rounds to an integer: four decimal places.
                Log(section, b.Key, Num((int)(*b.Field * 10000) / 10000.0));
            }
        }
    }

    template <class Type, class Index, int N> void Each_Type(CCINIClass& ini)
    {
        for (int i = 0; i < N; i++)
            Apply_Type(ini,
                       const_cast<TechnoTypeClass&>(static_cast<TechnoTypeClass const&>(Type::As_Reference((Index)i))));
    }
} // namespace

bool Browser_Load_Type_Rules(CCINIClass& ini)
{
    // ADR-0008 decision 5: the pack's copy only. The user path is searched
    // first by CCFileClass, so a stale copy written there by an earlier
    // build would shadow the pack; the page also deletes that copy.
    std::string path = Paths.Concatenate_Paths(Paths.Data_Path(), "RULES.INI");
    RawFileClass file(path.c_str());
    if (!file.Is_Available()) {
        std::printf("[browser-event] rules file=none\n");
        std::fflush(stdout);
        return false;
    }
    return ini.Load(file, false);
}

void Browser_Apply_Type_Rules(CCINIClass& ini)
{
    Applied = 0;
    Errors = 0;
    OwnerRules.clear();
    Each_Type<BuildingTypeClass, StructType, STRUCT_COUNT>(ini);
    Each_Type<UnitTypeClass, UnitType, UNIT_COUNT>(ini);
    Each_Type<InfantryTypeClass, InfantryType, INFANTRY_COUNT>(ini);
    Each_Type<AircraftTypeClass, AircraftType, AIRCRAFT_COUNT>(ini);
    Apply_Weapons(ini);
    Apply_Warheads(ini);
    Apply_House(ini, HOUSE_GOOD);
    Apply_House(ini, HOUSE_BAD);
    std::printf("[browser-event] rules applied=%d owners=%d errors=%d\n", Applied, (int)OwnerRules.size(), Errors);
    std::fflush(stdout);
    // Ownership takes effect through the roster (roster.cpp calls back).
    Browser_Set_Roster(Browser_Full_Tech_Tree());
#ifdef WC_TYPE_RULES_DUMP
    Browser_Dump_Type_Rules();
#endif
}

void Browser_Apply_Rule_Owners(bool full_tech_tree)
{
    // ADR-0008 addendum (2026-12-03): the full tech tree is a test mode that
    // keeps the stock faction split; Owner= shapes the minimum roster only.
    if (full_tech_tree)
        return;
    for (const OwnerRule& rule : OwnerRules) {
        rule.Type->Ownable = (unsigned short)((rule.Type->Ownable & ~(HOUSEF_GOOD | HOUSEF_BAD)) | rule.Owners);
        std::printf("[browser-event] rules key=%s.Owner value=%s\n",
                    rule.Type->IniName,
                    Owner_Text(rule.Type->Ownable).c_str());
    }
    std::fflush(stdout);
}

void Browser_Log_Build_List(const char* when)
{
    static const HousesType factions[] = {HOUSE_GOOD, HOUSE_BAD};
    for (HousesType faction : factions) {
        std::string list;
        auto add = [&](TechnoTypeClass const& t) {
            if (t.IsBuildable && (t.Ownable & (1 << faction))) {
                if (!list.empty())
                    list += ",";
                list += t.IniName;
            }
        };
        for (int i = 0; i < STRUCT_COUNT; i++)
            add(BuildingTypeClass::As_Reference((StructType)i));
        for (int i = 0; i < UNIT_COUNT; i++)
            add(UnitTypeClass::As_Reference((UnitType)i));
        for (int i = 0; i < INFANTRY_COUNT; i++)
            add(InfantryTypeClass::As_Reference((InfantryType)i));
        for (int i = 0; i < AIRCRAFT_COUNT; i++)
            add(AircraftTypeClass::As_Reference((AircraftType)i));
        std::printf("[browser-event] build-list when=%s faction=%s types=%s\n",
                    when,
                    HouseTypeClass::As_Reference(faction).IniName,
                    list.c_str());
    }
    // Which faction each house in the match acts like.
    for (int i = 0; i < Houses.Count(); i++) {
        HouseClass* house = Houses.Ptr(i);
        if (house && house->Class->House >= HOUSE_MULTI1) {
            std::printf("[browser-event] house-faction house=%s faction=%s human=%d\n",
                        house->Class->IniName,
                        HouseTypeClass::As_Reference(house->ActLike).IniName,
                        house->IsHuman ? 1 : 0);
        }
    }
    std::fflush(stdout);
}

#ifdef WC_TYPE_RULES_DUMP
// One-off baseline dump (ADR-0008 decision 7). Never compiled into a shipped
// build: define WC_TYPE_RULES_DUMP locally, call it at the end of
// Browser_Apply_Type_Rules with an empty RULES.INI, and copy the
// `[rules-dump]` lines into game/content/rules/RULES.INI.
void Browser_Dump_Type_Rules()
{
    auto out = [](const char* line) { std::printf("[rules-dump] %s\n", line); };
    char b[512];
    auto type = [&](TechnoTypeClass const& t) {
        std::snprintf(b, sizeof(b), "[%s]", t.IniName);
        out(b);
        std::snprintf(b, sizeof(b), "Cost=%d", t.Cost);
        out(b);
        std::snprintf(b, sizeof(b), "Strength=%u", (unsigned)t.MaxStrength);
        out(b);
        std::snprintf(b, sizeof(b), "Armor=%s", ArmorNames[t.Armor]);
        out(b);
        std::snprintf(b, sizeof(b), "Sight=%d", t.SightRange);
        out(b);
        std::snprintf(b, sizeof(b), "Speed=%d", (int)t.MaxSpeed);
        out(b);
        std::snprintf(b, sizeof(b), "Primary=%s", Weapon_Name(t.Primary));
        out(b);
        std::snprintf(b, sizeof(b), "Secondary=%s", Weapon_Name(t.Secondary));
        out(b);
        std::snprintf(b, sizeof(b), "Prerequisite=%s", Prerequisite_Text(t.Pre).c_str());
        out(b);
        std::snprintf(b, sizeof(b), "TechLevel=%d", (int)t.Level);
        out(b);
        std::snprintf(b, sizeof(b), "Owner=%s", Owner_Text(t.Ownable).c_str());
        out(b);
        if (t.What_Am_I() == RTTI_UNITTYPE) {
            std::snprintf(b, sizeof(b), "ROT=%d", (int)static_cast<UnitTypeClass const&>(t).ROT);
            out(b);
        }
        if (t.What_Am_I() == RTTI_BUILDINGTYPE) {
            BuildingTypeClass const& bt = static_cast<BuildingTypeClass const&>(t);
            std::snprintf(b, sizeof(b), "Power=%d", bt.Power);
            out(b);
            std::snprintf(b, sizeof(b), "Drain=%d", bt.Drain);
            out(b);
            std::snprintf(b, sizeof(b), "Capacity=%u", bt.Capacity);
            out(b);
        }
        out("");
    };
    for (int i = 0; i < STRUCT_COUNT; i++)
        type(BuildingTypeClass::As_Reference((StructType)i));
    for (int i = 0; i < UNIT_COUNT; i++)
        type(UnitTypeClass::As_Reference((UnitType)i));
    for (int i = 0; i < INFANTRY_COUNT; i++)
        type(InfantryTypeClass::As_Reference((InfantryType)i));
    for (int i = 0; i < WEAPON_COUNT; i++) {
        WeaponTypeClass const& w = Weapons[i];
        std::snprintf(b,
                      sizeof(b),
                      "[%s]|Damage=%d|ROF=%d|Range=%s|Warhead=%s",
                      WeaponNames[i],
                      w.Attack,
                      w.ROF,
                      Num(w.Range / (double)CELL_LEPTON_W).c_str(),
                      w.Fires == BULLET_NONE ? "none" : WarheadNames[BulletTypeClass::As_Reference(w.Fires).Warhead]);
        out(b);
    }
    for (int i = 0; i < WARHEAD_COUNT; i++) {
        WarheadTypeClass const& h = Warheads[i];
        std::string verses;
        for (int a = 0; a < ARMOR_COUNT; a++)
            verses += (a ? "," : "") + Num(h.Modifier[a] * 100.0 / 256) + "%";
        std::snprintf(b, sizeof(b), "[%s]|Spread=%d|Verses=%s", WarheadNames[i], h.SpreadFactor, verses.c_str());
        out(b);
    }
    static const HousesType factions[] = {HOUSE_GOOD, HOUSE_BAD};
    for (HousesType f : factions) {
        HouseTypeClass const& h = HouseTypeClass::As_Reference(f);
        std::snprintf(b,
                      sizeof(b),
                      "[%s]|FirePower=%s|Groundspeed=%s|Airspeed=%s|Armor=%s|ROF=%s|Cost=%s|BuildTime=%s",
                      h.IniName,
                      Num((int)(h.FirepowerBias * 10000) / 10000.0).c_str(),
                      Num((int)(h.GroundspeedBias * 10000) / 10000.0).c_str(),
                      Num((int)(h.AirspeedBias * 10000) / 10000.0).c_str(),
                      Num((int)(h.ArmorBias * 10000) / 10000.0).c_str(),
                      Num((int)(h.ROFBias * 10000) / 10000.0).c_str(),
                      Num((int)(h.CostBias * 10000) / 10000.0).c_str(),
                      Num((int)(h.BuildSpeedBias * 10000) / 10000.0).c_str());
        out(b);
    }
    // The stock [AI], [IQ] and difficulty sections, as the engine exports them.
    CCINIClass stock;
    Rule.Export(stock);
    RawFileClass dump("/tmp/RULES-STOCK.INI");
    stock.Save(dump, false);
    if (FILE* f = std::fopen("/tmp/RULES-STOCK.INI", "r")) {
        char line[256];
        while (std::fgets(line, sizeof(line), f)) {
            line[strcspn(line, "\r\n")] = 0;
            out(line);
        }
        std::fclose(f);
    }
    std::fflush(stdout);
}
#endif

#endif
