package uz.asakaziyo.app

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.asakaziyo.app.data.AiRoutingMode
import uz.asakaziyo.app.data.AsakaV8ApiClient
import uz.asakaziyo.app.data.UnifiedAuthSession
import uz.asakaziyo.app.i18n.AsakaLocale
import uz.asakaziyo.app.i18n.resolveAsakaStrings
import uz.asakaziyo.app.i18n.toNewUzbekLatin

/**
 * ASAKA ZIYO Android v8.0.0 — Automated JVM Unit Test Suite
 *
 * Verifies v8 feature parity contracts:
 * 1. Brand Intro Config, Employee Auth, Telegram Deep-Link Auth status parsing & RBAC helpers
 * 2. AI Agent v8 response parsing (toolTrace, actions, sources, escalation ticket, fatwa flag)
 * 3. Community v8 group, message (object & array reactions), story, and leaderboard parsers
 * 4. Editorial Media Portal v8 parsers (Lenta, Social Posts, Reels, Galleries, Editorial Audio)
 * 5. Five-language localization & New Uzbek Latin preservation of Arabic text
 */
class AsakaV8UnitTests {

    private val expectedBaseUrl = BuildConfig.BACKEND_BASE_URL.trimEnd('/')

    @Test
    fun testBrandIntroAndEmployeeAuthParsing() {
        val introJson = JSONObject().apply {
            put("config", JSONObject().apply {
                put("headlineUz", "ASAKA ZIYO")
                put("subtitleUz", "Islomiy maʼrifat ekotizimi")
                put("versionLabel", "v8.0.0")
            })
        }
        val intro = AsakaV8ApiClient.parseBrandIntroJson(introJson)
        assertEquals("ASAKA ZIYO", intro.headlineUz)
        assertEquals("v8.0.0", intro.versionLabel)

        val empJson = JSONObject().apply {
            put("ok", true)
            put("sessionId", "sess_emp_800")
            put("accessToken", "tok_access_123")
            put("refreshToken", "tok_refresh_456")
            put("expiresAt", "2026-12-31T23:59:59Z")
            put("employee", JSONObject().apply {
                put("employeeId", "emp_1")
                put("loginId", "imam_asaka")
                put("fullName", "Ustoz Abdulloh")
                put("email", "imam@asakaziyo.uz")
                put("role", "IMAM")
            })
        }
        val session = AsakaV8ApiClient.parseEmployeeAuthJson(empJson)
        assertNotNull(session)
        assertTrue(session!!.isAuthenticated)
        assertEquals("employee", session.subjectType)
        assertEquals("imam", session.role)
        assertTrue(session.isStaffAdmin)
        assertEquals("tok_access_123", session.accessToken)
    }

    @Test
    fun testTelegramAuthPendingAndConfirmedParsing() {
        val pendingJson = JSONObject().apply {
            put("status", "pending")
        }
        val (pStatus, pSession) = AsakaV8ApiClient.parseTelegramStatusJson(pendingJson)
        assertEquals("pending", pStatus)
        assertNull(pSession)

        val confirmedJson = JSONObject().apply {
            put("status", "confirmed")
            put("sessionId", "sess_tg_1")
            put("accessToken", "tg_tok_abc")
            put("refreshToken", "tg_ref_def")
            put("user", JSONObject().apply {
                put("internalUserId", "usr_tg_77")
                put("firstName", "Bilol")
                put("lastName", "Karimov")
                put("telegramUsername", "bilol_k")
                put("telegramId", "99887766")
                put("role", "user")
            })
        }
        val (cStatus, cSession) = AsakaV8ApiClient.parseTelegramStatusJson(confirmedJson)
        assertEquals("confirmed", cStatus)
        assertNotNull(cSession)
        assertEquals("Bilol Karimov", cSession!!.displayName)
        assertEquals("usr_tg_77", cSession.userId)
        assertFalse(cSession.isStaffAdmin)

        val guest = UnifiedAuthSession()
        assertFalse(guest.isAuthenticated)
        assertFalse(guest.isStaffAdmin)
    }

    @Test
    fun testAiAgentV8ResponseParsingWithTracesActionsSourcesAndEscalation() {
        assertEquals(3, AiRoutingMode.entries.size)
        val raw = JSONObject().apply {
            put("success", true)
            put("reply", "Tahajjud namozi kechaning oxirgi uchinchi qismida oʻqiladi.")
            put("modelUsed", "gemini-2.5-pro")
            put("routingMode", "deep")
            put("reasoningTier", "tier-2")
            put("sensitiveFatwaDetected", true)
            put("latencyMs", 842L)
            put("toolTrace", JSONArray().apply {
                put(JSONObject().apply {
                    put("id", "t1")
                    put("name", "prayer_schedule_lookup")
                    put("labelUz", "Asaka taqvimi")
                    put("status", "ok")
                    put("durationMs", 45L)
                })
            })
            put("actions", JSONArray().apply {
                put(JSONObject().apply {
                    put("id", "act_prayer")
                    put("type", "navigate")
                    put("targetTab", "prayer")
                    put("label", "Namoz vaqtlari")
                })
            })
            put("sources", JSONArray().apply {
                put(JSONObject().apply {
                    put("type", "hadith")
                    put("title", "Sahih al-Buxoriy")
                    put("ref", "1145")
                })
            })
            put("escalation", JSONObject().apply {
                put("ticketId", "IMAM-409")
                put("target", "imam")
                put("category", "fiqh")
                put("createdAt", "2026-12-03T10:00:00Z")
            })
        }

        val parsed = AsakaV8ApiClient.parseAiAgentResponseJson(raw)
        assertTrue(parsed.ok)
        assertEquals("gemini-2.5-pro", parsed.modelUsed)
        assertEquals("deep", parsed.routingMode)
        assertTrue(parsed.sensitiveFatwaDetected)
        assertEquals(1, parsed.toolTrace.size)
        assertEquals("Asaka taqvimi", parsed.toolTrace[0].labelUz)
        assertEquals(1, parsed.actions.size)
        assertEquals("prayer", parsed.actions[0].targetTab)
        assertEquals(1, parsed.sources.size)
        assertEquals("Sahih al-Buxoriy", parsed.sources[0].title)
        assertEquals("IMAM-409", parsed.escalation?.ticketId)
    }

    @Test
    fun testCommunityV8ParsersSupportObjectAndArrayReactions() {
        val groupJson = JSONObject().apply {
            put("id", "grp_general")
            put("title", "Umumiy Suhbat")
            put("kind", "public")
            put("memberCount", 128)
            put("unreadCount", 3)
            put("pinnedText", "Juma muborak!")
        }
        val group = AsakaV8ApiClient.parseCommunityGroupJson(groupJson)
        assertEquals("grp_general", group.id)
        assertEquals(128, group.memberCount)
        assertEquals("Juma muborak!", group.pinnedText)

        // Object map format: { "❤️": ["u1", "u2"], "👍": ["u3"] }
        val msgObjReactions = JSONObject().apply {
            put("id", "m1")
            put("groupId", "grp_general")
            put("senderId", "u2")
            put("senderName", "Ahmad")
            put("text", "Assalomu alaykum!")
            put("reactions", JSONObject().apply {
                put("❤️", JSONArray().apply { put("u1"); put("u2") })
                put("👍", JSONArray().apply { put("u3") })
            })
        }
        val m1 = AsakaV8ApiClient.parseCommunityMessageJson(msgObjReactions, myUserId = "u1")
        assertEquals(2, m1.reactions.size)
        val heart = m1.reactions.first { it.emoji == "❤️" }
        assertEquals(2, heart.count)
        assertTrue(heart.reactedByMe)

        // Array format: [ { "emoji": "🤲", "count": 4, "reactedByMe": true } ]
        val msgArrReactions = JSONObject().apply {
            put("id", "m2")
            put("groupId", "grp_general")
            put("senderId", "u3")
            put("senderName", "Zayd")
            put("text", "Omin")
            put("reactions", JSONArray().apply {
                put(JSONObject().apply {
                    put("emoji", "🤲")
                    put("count", 4)
                    put("reactedByMe", true)
                })
            })
        }
        val m2 = AsakaV8ApiClient.parseCommunityMessageJson(msgArrReactions, myUserId = "u1")
        assertEquals(1, m2.reactions.size)
        assertEquals(4, m2.reactions[0].count)
        assertTrue(m2.reactions[0].reactedByMe)

        val storyJson = JSONObject().apply {
            put("id", "st_1")
            put("authorId", "u1")
            put("authorName", "Imom")
            put("title", "Juma Xutbasi")
            put("mediaUrl", "/uploads/story_1.jpg")
            put("viewerIds", JSONArray().apply { put("u1"); put("u9") })
        }
        val story = AsakaV8ApiClient.parseCommunityStoryJson(storyJson, myUserId = "u1")
        assertEquals("$expectedBaseUrl/uploads/story_1.jpg", story.mediaUrl)
        assertTrue(story.viewedByMe)
        assertEquals(2, story.viewsCount)

        val lbJson = JSONObject().apply {
            put("items", JSONArray().apply {
                put(JSONObject().apply {
                    put("rank", 1)
                    put("userId", "u1")
                    put("displayName", "Umar")
                    put("score", 950)
                    put("badgeTitle", "Faol Aʼzo")
                })
            })
        }
        val lb = AsakaV8ApiClient.parseCommunityLeaderboardJson(lbJson)
        assertEquals(1, lb.size)
        assertEquals(950, lb[0].score)
    }

    @Test
    fun testEditorialMediaPortalV8ParsersResolveRelativeUrls() {
        val lentaJson = JSONObject().apply {
            put("items", JSONArray().apply {
                put(JSONObject().apply {
                    put("id", "len_1")
                    put("kind", "article")
                    put("slug", "ramazon-fazilati")
                    put("title", "Ramazon Fazilati")
                    put("coverUrl", "/media/covers/ramazon.jpg")
                    put("viewsCount", 410)
                })
            })
        }
        val lenta = AsakaV8ApiClient.parseLentaJson(lentaJson)
        assertEquals(1, lenta.size)
        assertEquals("$expectedBaseUrl/media/covers/ramazon.jpg", lenta[0].coverUrl)
        assertEquals(410, lenta[0].viewsCount)

        val postsJson = JSONObject().apply {
            put("posts", JSONArray().apply {
                put(JSONObject().apply {
                    put("id", "sp_1")
                    put("platform", "telegram")
                    put("title", "Bugungi dars")
                    put("externalUrl", "https://t.me/asakaziyo/101")
                })
            })
        }
        val posts = AsakaV8ApiClient.parseSocialPostsJson(postsJson)
        assertEquals(1, posts.size)
        assertEquals("telegram", posts[0].platform)

        val reelsJson = JSONObject().apply {
            put("reels", JSONArray().apply {
                put(JSONObject().apply {
                    put("id", "r_1")
                    put("title", "Tajvid qoidasi")
                    put("videoUrl", "/media/reels/tajvid.mp4")
                    put("durationSeconds", 58)
                })
            })
        }
        val reels = AsakaV8ApiClient.parseReelsJson(reelsJson)
        assertEquals(1, reels.size)
        assertEquals(58, reels[0].durationSec)
        assertEquals("$expectedBaseUrl/media/reels/tajvid.mp4", reels[0].videoUrl)

        val galJson = JSONObject().apply {
            put("galleries", JSONArray().apply {
                put(JSONObject().apply {
                    put("id", "g_1")
                    put("title", "Asaka Masjidi")
                    put("images", JSONArray().apply {
                        put(JSONObject().apply { put("url", "/media/gal/1.jpg") })
                        put("/media/gal/2.jpg")
                    })
                })
            })
        }
        val gals = AsakaV8ApiClient.parseGalleriesJson(galJson)
        assertEquals(1, gals.size)
        assertEquals(2, gals[0].imageUrls.size)
        assertEquals("$expectedBaseUrl/media/gal/1.jpg", gals[0].coverUrl)

        val audioJson = JSONObject().apply {
            put("audio", JSONArray().apply {
                put(JSONObject().apply {
                    put("id", "ea_1")
                    put("title", "Sabr va Shukr")
                    put("speaker", "Ustoz")
                    put("audioUrl", "/media/audio/sabr.mp3")
                    put("durationSeconds", 640)
                })
            })
        }
        val audio = AsakaV8ApiClient.parseEditorialAudioJson(audioJson)
        assertEquals(1, audio.size)
        assertEquals("$expectedBaseUrl/media/audio/sabr.mp3", audio[0].audioUrl)
        assertEquals(640, audio[0].durationSec)
    }

    @Test
    fun testFiveLanguageLocalizationPreservesArabicAcrossScripts() {
        val arabic = "لَا إِلَٰهَ إِلَّا اللَّهُ"
        assertEquals(arabic, toNewUzbekLatin(arabic))
        AsakaLocale.entries.forEach { loc ->
            val strings = resolveAsakaStrings(loc)
            assertFalse(strings.navHome.isBlank())
            assertFalse(strings.aiAssistant.isBlank())
        }
        assertEquals("Media Lenta v8", resolveAsakaStrings(AsakaLocale.UZ_LATN).pick("Media Lenta v8", "Медиа Лента v8", "Медиа Лента", "Media Feed"))
        assertEquals("Медиа Лента v8", resolveAsakaStrings(AsakaLocale.UZ_CYRL).pick("Media Lenta v8", "Медиа Лента v8", "Медиа Лента", "Media Feed"))
        assertEquals("Медиа Лента", resolveAsakaStrings(AsakaLocale.RU).pick("Media Lenta v8", "Медиа Лента v8", "Медиа Лента", "Media Feed"))
        assertEquals("Media Feed", resolveAsakaStrings(AsakaLocale.EN).pick("Media Lenta v8", "Медиа Лента v8", "Медиа Лента", "Media Feed"))
    }
}
