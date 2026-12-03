// Skirmish saves for the browser build (ADR-0007). See save_session.h.
#ifdef WC_SKIRMISH_SAVES
#include "save_session.h"
#include "tiberiandawn/function.h"
#ifdef WC_MINIMUM_ROSTER
#include "roster.h"
#endif

#include <algorithm>
#include <cstdio>
#include <cstring>
#include <string>
#include <vector>

namespace
{
    // The build identity: the page derives it from the engine and data
    // hashes (shell.html) and passes it as --save-id. Lower-case hex.
    char SaveId[40] = "";

    const char MAGIC[4] = {'W', 'C', 'S', 'V'};
    // 2: FullTechTree, the build rules the match was played with.
    const unsigned BLOCK_VERSION = 2;

#pragma pack(push, 1)
    struct BlockHeader
    {
        char Magic[4];
        unsigned Version;
        unsigned Length; // bytes of the SessionBlock that follows
    };

    // What the skirmish setup dialog (nulldlg.cpp) and the scenario loader
    // set for a match, and what the game loop, win and loss checks and the
    // score screen read back. The scenario list, colour tables and network
    // settings are rebuilt at startup and are not saved.
    struct SessionBlock
    {
        char SaveId[40];
        int GameToPlay;
        int ScenPlayer;
        SpecialClass Special;
        int MPlayerCount;
        int MPlayerGhosts;
        int MPlayerBases;
        int MPlayerCredits;
        int MPlayerTiberium;
        int MPlayerGoodies;
        int MPlayerUnitCount;
        int MPlayerColorIdx;
        int MPlayerPrefColor;
        int MPlayerHouse;
        int MPlayerBlitz;
        int MPlayerObiWan;
        int MPlayerSolo;
        int MPlayerNumScores;
        int MPlayerGamesPlayed;
        int MPlayerCurGame;
        int MPlayerWinner;
        unsigned char MPlayerLocalID;
        unsigned char MPlayerID[MAX_PLAYERS];
        int MPlayerHouses[MAX_PLAYERS];
        char MPlayerNames[MAX_PLAYERS][MPLAYER_NAME_MAX];
        char MPlayerName[MPLAYER_NAME_MAX];
        MPlayerScoreType MPlayerScore[MAX_MULTI_NAMES];
        // The roster mode in force (roster.cpp): 1 for the stock tech tree.
        int FullTechTree;
    };
#pragma pack(pop)

    void Capture(SessionBlock& b)
    {
        memset(&b, 0, sizeof(b));
        strncpy(b.SaveId, SaveId, sizeof(b.SaveId) - 1);
        b.GameToPlay = GameToPlay;
        b.ScenPlayer = ScenPlayer;
        b.Special = Special;
        b.MPlayerCount = MPlayerCount;
        b.MPlayerGhosts = MPlayerGhosts;
        b.MPlayerBases = MPlayerBases;
        b.MPlayerCredits = MPlayerCredits;
        b.MPlayerTiberium = MPlayerTiberium;
        b.MPlayerGoodies = MPlayerGoodies;
        b.MPlayerUnitCount = MPlayerUnitCount;
        b.MPlayerColorIdx = MPlayerColorIdx;
        b.MPlayerPrefColor = MPlayerPrefColor;
        b.MPlayerHouse = MPlayerHouse;
        b.MPlayerBlitz = MPlayerBlitz;
        b.MPlayerObiWan = MPlayerObiWan;
        b.MPlayerSolo = MPlayerSolo;
        b.MPlayerNumScores = MPlayerNumScores;
        b.MPlayerGamesPlayed = MPlayerGamesPlayed;
        b.MPlayerCurGame = MPlayerCurGame;
        b.MPlayerWinner = MPlayerWinner;
        b.MPlayerLocalID = MPlayerLocalID;
        for (int i = 0; i < MAX_PLAYERS; i++) {
            b.MPlayerID[i] = MPlayerID[i];
            b.MPlayerHouses[i] = MPlayerHouses[i];
            memcpy(b.MPlayerNames[i], MPlayerNames[i], MPLAYER_NAME_MAX);
        }
        memcpy(b.MPlayerName, MPlayerName, MPLAYER_NAME_MAX);
        memcpy(b.MPlayerScore, MPlayerScore, sizeof(b.MPlayerScore));
#ifdef WC_MINIMUM_ROSTER
        b.FullTechTree = Browser_Full_Tech_Tree() ? 1 : 0;
#else
        b.FullTechTree = 0;
#endif
    }

    void Apply(SessionBlock const& b)
    {
        GameToPlay = (GameType)b.GameToPlay;
        ScenPlayer = (ScenarioPlayerType)b.ScenPlayer;
        Special = b.Special;
        MPlayerCount = b.MPlayerCount;
        MPlayerGhosts = b.MPlayerGhosts;
        MPlayerBases = b.MPlayerBases != 0;
        MPlayerCredits = b.MPlayerCredits;
        MPlayerTiberium = b.MPlayerTiberium;
        MPlayerGoodies = b.MPlayerGoodies;
        MPlayerUnitCount = b.MPlayerUnitCount;
        MPlayerColorIdx = b.MPlayerColorIdx;
        MPlayerPrefColor = b.MPlayerPrefColor;
        MPlayerHouse = (HousesType)b.MPlayerHouse;
        MPlayerBlitz = b.MPlayerBlitz;
        MPlayerObiWan = b.MPlayerObiWan;
        MPlayerSolo = b.MPlayerSolo;
        MPlayerNumScores = b.MPlayerNumScores;
        MPlayerGamesPlayed = b.MPlayerGamesPlayed;
        MPlayerCurGame = b.MPlayerCurGame;
        MPlayerWinner = b.MPlayerWinner;
        MPlayerLocalID = b.MPlayerLocalID;
        for (int i = 0; i < MAX_PLAYERS; i++) {
            MPlayerID[i] = b.MPlayerID[i];
            MPlayerHouses[i] = (HousesType)b.MPlayerHouses[i];
            memcpy(MPlayerNames[i], b.MPlayerNames[i], MPLAYER_NAME_MAX);
            MPlayerNames[i][MPLAYER_NAME_MAX - 1] = '\0';
        }
        memcpy(MPlayerName, b.MPlayerName, MPLAYER_NAME_MAX);
        MPlayerName[MPLAYER_NAME_MAX - 1] = '\0';
        memcpy(MPlayerScore, b.MPlayerScore, sizeof(MPlayerScore));
#ifdef WC_MINIMUM_ROSTER
        // The match goes on with the build rules it was saved with, whatever
        // Settings say now.
        Browser_Set_Roster(b.FullTechTree != 0);
#endif
    }

    const char* Mode_Name(int mode)
    {
        if (mode == GAME_SKIRMISH)
            return "skirmish";
        if (mode == GAME_NORMAL)
            return "campaign";
        return "other";
    }
} // namespace

void Browser_Save_Session_Parse(int argc, char** argv)
{
    static const char prefix[] = "--save-id=";
    for (int i = 1; i < argc; i++) {
        if (!argv[i] || strncmp(argv[i], prefix, sizeof(prefix) - 1) != 0)
            continue;
        const char* value = argv[i] + sizeof(prefix) - 1;
        size_t n = strlen(value);
        bool hex = n > 0 && n < sizeof(SaveId);
        for (size_t c = 0; hex && c < n; c++)
            hex = (value[c] >= '0' && value[c] <= '9') || (value[c] >= 'a' && value[c] <= 'f');
        if (hex) {
            strcpy(SaveId, value);
        } else {
            std::printf("[browser-game] ignored invalid --save-id\n");
        }
    }
    std::printf("[browser-event] save-id value=%s\n", SaveId[0] ? SaveId : "none");
    std::fflush(stdout);
}

bool Browser_Save_Session(FileClass& file)
{
    SessionBlock block;
    Capture(block);
    BlockHeader header;
    memcpy(header.Magic, MAGIC, sizeof(MAGIC));
    header.Version = BLOCK_VERSION;
    header.Length = sizeof(block);
    return file.Write(&header, sizeof(header)) == (int)sizeof(header)
           && file.Write(&block, sizeof(block)) == (int)sizeof(block);
}

bool Browser_Load_Session(FileClass& file, bool apply, const char** reason, int* side)
{
    BlockHeader header;
    SessionBlock block;
    const char* why = nullptr;
    if (file.Read(&header, sizeof(header)) != (int)sizeof(header) || memcmp(header.Magic, MAGIC, sizeof(MAGIC)) != 0) {
        why = "format";
    } else if (header.Version != BLOCK_VERSION || header.Length != sizeof(block)) {
        why = "version";
    } else if (file.Read(&block, sizeof(block)) != (int)sizeof(block)) {
        why = "format";
    } else {
        block.SaveId[sizeof(block.SaveId) - 1] = '\0';
        if (strcmp(block.SaveId, SaveId) != 0)
            why = "build";
    }
    if (reason)
        *reason = why;
    if (why)
        return false;
    if (side && block.GameToPlay == GAME_SKIRMISH)
        *side = block.MPlayerHouse;
    if (apply)
        Apply(block);
    return true;
}

void Browser_Log_Save_Event(const char* what, int slot)
{
    std::vector<std::string> names;
    int credits = -1;
    const char* house = "none";
    if (PlayerPtr) {
        credits = PlayerPtr->Available_Money();
        house = PlayerPtr->Class->IniName;
        for (int i = 0; i < Buildings.Count(); i++) {
            BuildingClass* b = Buildings.Ptr(i);
            if (b && !b->IsInLimbo && b->House == PlayerPtr)
                names.push_back(b->Class->IniName);
        }
    }
    std::sort(names.begin(), names.end());
    std::string list;
    for (size_t i = 0; i < names.size(); i++)
        list += (i ? "," : "") + names[i];
    std::printf("[browser-event] %s slot=%d mode=%s house=%s credits=%d buildings=%s\n",
                what,
                slot,
                Mode_Name(GameToPlay),
                house,
                credits,
                list.empty() ? "none" : list.c_str());
    std::fflush(stdout);
}

void Browser_Log_Save_Refused(int slot, const char* reason)
{
    std::printf("[browser-event] save-refused slot=%d reason=%s\n", slot, reason ? reason : "unknown");
    std::fflush(stdout);
}
#endif
