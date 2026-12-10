package uz.asakaziyo.app.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import uz.asakaziyo.app.BuildConfig
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

/**
 * ASAKA ZIYO v8.0.0 — Unified Auth, Community v8, Editorial Media Portal & AI Agent Client
 *
 * Strictly zero hardcoded secrets. Uses central ASAKA ZIYO backend (asakaziyo.ai.studio with
 * automatic Cloud Run fallback on transport/DNS/502-504 errors) via OkHttp (full HTTP PATCH &
 * DELETE-with-body support for Community Edit and Play-compliant Account Deletion).
 */
object AsakaV8ApiClient {
    private val primaryBaseUrl: String = BuildConfig.BACKEND_BASE_URL.trimEnd('/')
    private val fallbackBaseUrl: String = BuildConfig.FALLBACK_CLOUDRUN_URL.trimEnd('/')
    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()
    private val baseHttpClient: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(18, TimeUnit.SECONDS)
        .readTimeout(18, TimeUnit.SECONDS)
        .writeTimeout(18, TimeUnit.SECONDS)
        .followRedirects(true)
        .build()

    private suspend fun requestJson(
        method: String,
        path: String,
        body: JSONObject? = null,
        bearerToken: String? = null,
        extraHeaders: Map<String, String> = emptyMap(),
        timeoutMs: Int = 18_000
    ): Pair<Int, JSONObject?> = withContext(Dispatchers.IO) {
        val candidates = listOf(primaryBaseUrl, fallbackBaseUrl).distinct().filter { it.isNotBlank() }
        val client = if (timeoutMs == 18_000) {
            baseHttpClient
        } else {
            baseHttpClient.newBuilder()
                .connectTimeout(timeoutMs.toLong(), TimeUnit.MILLISECONDS)
                .readTimeout(timeoutMs.toLong(), TimeUnit.MILLISECONDS)
                .writeTimeout(timeoutMs.toLong(), TimeUnit.MILLISECONDS)
                .build()
        }
        var lastCode = 0
        var lastJson: JSONObject? = null

        for (base in candidates) {
            try {
                val upperMethod = method.uppercase()
                val reqBody = when {
                    body != null -> body.toString().toRequestBody(jsonMediaType)
                    upperMethod == "POST" || upperMethod == "PUT" || upperMethod == "PATCH" ->
                        "{}".toRequestBody(jsonMediaType)
                    else -> null
                }
                val builder = Request.Builder()
                    .url("$base$path")
                    .header("Accept", "application/json")
                    .header("User-Agent", "AsakaZiyo-Android/${BuildConfig.VERSION_NAME}")
                    .method(upperMethod, reqBody)

                if (!bearerToken.isNullOrBlank()) {
                    builder.header("Authorization", "Bearer ${bearerToken.trim()}")
                }
                extraHeaders.forEach { (k, v) ->
                    if (v.isNotBlank()) builder.header(k, v)
                }

                client.newCall(builder.build()).execute().use { resp ->
                    val code = resp.code
                    val text = resp.body?.string().orEmpty().trim()
                    val parsed = if (text.startsWith("{")) JSONObject(text) else null
                    lastCode = code
                    lastJson = parsed
                    // Stop trying fallback if server responded cleanly (any HTTP status except 502/503/504)
                    if (code in 200..499 || code == 500) {
                        return@withContext code to parsed
                    }
                }
            } catch (_: Exception) {
                lastCode = 0
                lastJson = null
            }
        }
        lastCode to lastJson
    }

    private fun communityHeaders(
        userId: String,
        displayName: String,
        bearerToken: String?
    ): Map<String, String> = mapOf(
        "x-community-user-id" to userId,
        "x-community-user-name" to displayName,
        "x-asaka-user-id" to userId
    )

    // =========================================================================
    // 1. UNIFIED AUTH (/api/intro/config & /api/auth/*)
    // =========================================================================

    fun parseBrandIntroJson(json: JSONObject): BrandIntroConfig {
        val c = json.optJSONObject("config") ?: json
        return BrandIntroConfig(
            headlineUz = c.optString("headlineUz", c.optString("titleUz", "ASAKA ZIYO")).ifBlank { "ASAKA ZIYO" },
            subtitleUz = c.optString("subtitleUz", "Islomiy maʼrifat, Qurʼon, Namoz va Jamoa ekotizimi")
                .ifBlank { "Islomiy maʼrifat, Qurʼon, Namoz va Jamoa ekotizimi" },
            versionLabel = c.optString("versionLabel", "v8.0.0").ifBlank { "v8.0.0" }
        )
    }

    fun parseEmployeeAuthJson(json: JSONObject): UnifiedAuthSession? {
        val emp = json.optJSONObject("employee") ?: return null
        val access = json.optString("accessToken", "").trim()
        if (access.isBlank()) return null
        val empId = emp.optString("employeeId", emp.optString("id", "")).trim()
        val loginId = emp.optString("loginId", emp.optString("username", "")).trim()
        val fullName = emp.optString("fullName", emp.optString("displayName", loginId)).trim()
        return UnifiedAuthSession(
            isAuthenticated = true,
            subjectType = "employee",
            userId = empId.ifBlank { "emp_$loginId" },
            username = loginId,
            displayName = fullName.ifBlank { "ASAKA ZIYO Xodimi" },
            email = emp.optString("email", ""),
            role = emp.optString("role", "ADMIN").lowercase(),
            photoUrl = emp.optString("avatarUrl", ""),
            sessionId = json.optString("sessionId", ""),
            accessToken = access,
            refreshToken = json.optString("refreshToken", ""),
            expiresAt = json.optString("expiresAt", "")
        )
    }

    fun parseTelegramStatusJson(json: JSONObject): Pair<String, UnifiedAuthSession?> {
        val status = json.optString("status", "pending").lowercase()
        if (status != "confirmed") return status to null
        val user = json.optJSONObject("user") ?: return status to null
        val access = json.optString("accessToken", "").trim()
        if (access.isBlank()) return status to null
        val uid = user.optString("internalUserId", user.optString("userId", "")).trim()
        val first = user.optString("firstName", "").trim()
        val last = user.optString("lastName", "").trim()
        val uname = user.optString("telegramUsername", user.optString("username", "")).trim()
        val display = listOf(first, last).filter { it.isNotBlank() }.joinToString(" ")
            .ifBlank { if (uname.isNotBlank()) "@$uname" else "Telegram Aʼzosi" }
        return status to UnifiedAuthSession(
            isAuthenticated = true,
            subjectType = "user",
            userId = uid,
            username = uname,
            displayName = display,
            role = user.optString("role", "user").lowercase(),
            telegramId = user.optString("telegramId", ""),
            photoUrl = user.optString("photoUrl", ""),
            sessionId = json.optString("sessionId", ""),
            accessToken = access,
            refreshToken = json.optString("refreshToken", ""),
            expiresAt = json.optString("expiresAt", "")
        )
    }

    suspend fun fetchBrandIntroConfig(): BrandIntroConfig? {
        val (code, json) = requestJson("GET", "/api/intro/config")
        if (code != 200 || json == null) return null
        return parseBrandIntroJson(json)
    }

    suspend fun loginEmployee(
        loginId: String,
        password: String,
        deviceLabel: String = "Android App v8"
    ): Pair<UnifiedAuthSession?, String?> {
        val body = JSONObject().apply {
            put("loginId", loginId.trim())
            put("password", password)
            put("deviceLabel", deviceLabel)
            put("platform", "web")
        }
        val (code, json) = requestJson("POST", "/api/auth/employee/login", body)
        if (code in 200..299 && json != null && json.optBoolean("ok", false)) {
            val session = parseEmployeeAuthJson(json)
            if (session != null) return session to null
        }
        return null to (json?.optString("error", "Login yoki parol notoʻgʻri") ?: "Server bilan aloqa yoʻq")
    }

    suspend fun requestEmployeePasswordReset(loginId: String): Pair<Boolean, String> {
        val body = JSONObject().apply { put("loginId", loginId.trim()) }
        val (code, json) = requestJson("POST", "/api/auth/employee/password-reset-request", body)
        val ok = code in 200..299 && json?.optBoolean("ok", false) == true
        val msg = json?.optString("message", "")?.ifBlank { json?.optString("error", "").orEmpty() } ?: ""
        return ok to msg.ifBlank {
            if (ok) "Parolni tiklash soʻrovi super adminlarga yuborildi." else "Soʻrov yuborib boʻlmadi."
        }
    }

    suspend fun startTelegramLogin(deviceLabel: String = "ASAKA ZIYO Android v8"): PendingTelegramAuth? {
        val body = JSONObject().apply {
            put("platform", "web")
            put("deviceLabel", deviceLabel)
        }
        val (code, json) = requestJson("POST", "/api/auth/telegram/start", body)
        if (code !in 200..299 || json == null || !json.optBoolean("ok", false)) return null
        val token = json.optString("token", "").trim()
        if (token.isBlank()) return null
        val deepLink = json.optString("deepLink", "").trim()
        val botUsername = json.optString("botUsername", "").trim().removePrefix("@")
        val resolvedUrl = deepLink.ifBlank {
            if (botUsername.isNotBlank()) "https://t.me/$botUsername?start=auth_$token" else ""
        }
        return PendingTelegramAuth(
            token = token,
            botUrl = resolvedUrl,
            deepLink = resolvedUrl,
            expiresAt = json.optString("expiresAt", ""),
            status = "pending"
        )
    }

    suspend fun pollTelegramStatus(token: String): Pair<String, UnifiedAuthSession?> {
        val encoded = URLEncoder.encode(token.trim(), "UTF-8")
        val (code, json) = requestJson("GET", "/api/auth/telegram/status/$encoded")
        if (code == 404) return "expired" to null
        if (code != 200 || json == null) return "pending" to null
        return parseTelegramStatusJson(json)
    }

    suspend fun verifyCurrentSession(accessToken: String): Pair<Boolean, UnifiedAuthSession?> {
        if (accessToken.isBlank()) return false to null
        val (code, json) = requestJson("GET", "/api/auth/session", bearerToken = accessToken)
        if (code != 200 || json == null || !json.optBoolean("authenticated", false)) {
            return false to null
        }
        val subjectType = json.optString("subjectType", "user")
        return if (subjectType == "employee") {
            val emp = json.optJSONObject("employee") ?: return false to null
            true to UnifiedAuthSession(
                isAuthenticated = true,
                subjectType = "employee",
                userId = emp.optString("employeeId", emp.optString("id", "")),
                username = emp.optString("loginId", emp.optString("username", "")),
                displayName = emp.optString("fullName", "Xodim"),
                email = emp.optString("email", ""),
                role = emp.optString("role", "ADMIN").lowercase(),
                photoUrl = emp.optString("avatarUrl", ""),
                sessionId = json.optString("sessionId", ""),
                accessToken = accessToken,
                expiresAt = json.optString("expiresAt", "")
            )
        } else {
            val u = json.optJSONObject("user") ?: return false to null
            val first = u.optString("firstName", "").trim()
            val last = u.optString("lastName", "").trim()
            val uname = u.optString("telegramUsername", "").trim()
            true to UnifiedAuthSession(
                isAuthenticated = true,
                subjectType = "user",
                userId = u.optString("internalUserId", ""),
                username = uname,
                displayName = listOf(first, last).filter { it.isNotBlank() }.joinToString(" ")
                    .ifBlank { if (uname.isNotBlank()) "@$uname" else "Aʼzo" },
                role = u.optString("role", "user").lowercase(),
                telegramId = u.optString("telegramId", ""),
                photoUrl = u.optString("photoUrl", ""),
                sessionId = json.optString("sessionId", ""),
                accessToken = accessToken,
                expiresAt = json.optString("expiresAt", "")
            )
        }
    }

    suspend fun refreshSession(refreshToken: String, current: UnifiedAuthSession): UnifiedAuthSession? {
        if (refreshToken.isBlank()) return null
        val body = JSONObject().apply { put("refreshToken", refreshToken) }
        val (code, json) = requestJson("POST", "/api/auth/session/refresh", body)
        if (code != 200 || json == null || !json.optBoolean("ok", false)) return null
        val newAccess = json.optString("accessToken", "").trim()
        if (newAccess.isBlank()) return null
        return current.copy(
            accessToken = newAccess,
            refreshToken = json.optString("refreshToken", refreshToken).ifBlank { refreshToken },
            sessionId = json.optString("sessionId", current.sessionId),
            expiresAt = json.optString("expiresAt", current.expiresAt)
        )
    }

    suspend fun logoutSession(accessToken: String): Boolean {
        val body = JSONObject().apply { put("accessToken", accessToken) }
        val (code, _) = requestJson("POST", "/api/auth/session/logout", body, bearerToken = accessToken)
        return code in 200..299
    }

    suspend fun listActiveSessions(accessToken: String): List<UnifiedActiveSessionItem> {
        if (accessToken.isBlank()) return emptyList()
        val (code, json) = requestJson("GET", "/api/auth/sessions", bearerToken = accessToken)
        if (code != 200 || json == null) return emptyList()
        val currentId = json.optString("currentSessionId", "")
        val arr = json.optJSONArray("sessions") ?: return emptyList()
        val out = mutableListOf<UnifiedActiveSessionItem>()
        for (i in 0 until arr.length()) {
            val s = arr.optJSONObject(i) ?: continue
            val sid = s.optString("sessionId", "")
            out.add(
                UnifiedActiveSessionItem(
                    sessionId = sid,
                    deviceLabel = s.optString("deviceLabel", "Qurilma"),
                    platform = s.optString("platform", "web"),
                    createdAt = s.optString("createdAt", ""),
                    lastUsedAt = s.optString("lastUsedAt", ""),
                    expiresAt = s.optString("expiresAt", ""),
                    isCurrent = sid == currentId
                )
            )
        }
        return out
    }

    suspend fun revokeSession(accessToken: String, sessionId: String): Boolean {
        val encoded = URLEncoder.encode(sessionId, "UTF-8")
        val (code, json) = requestJson(
            "POST",
            "/api/auth/sessions/$encoded/revoke",
            JSONObject(),
            bearerToken = accessToken
        )
        return code in 200..299 && json?.optBoolean("ok", false) == true
    }

    suspend fun deleteAccount(accessToken: String, confirmation: String): Pair<Boolean, String> {
        val body = JSONObject().apply { put("confirmation", confirmation.trim()) }
        val (code, json) = requestJson("DELETE", "/api/auth/account", body, bearerToken = accessToken)
        val ok = code in 200..299 && json?.optBoolean("ok", false) == true
        return ok to (json?.optString("message", "")?.ifBlank { json?.optString("error", "").orEmpty() } ?: "")
    }

    // =========================================================================
    // 2. AI AGENT v8 (/api/agent/chat & /api/ai/conversations)
    // =========================================================================

    fun parseAiAgentResponseJson(json: JSONObject, fallbackMode: String = "auto"): AiAgentResponse {
        val traceList = mutableListOf<AiToolTraceItem>()
        val traceArr = json.optJSONArray("toolTrace") ?: JSONArray()
        for (i in 0 until traceArr.length()) {
            val t = traceArr.optJSONObject(i) ?: continue
            traceList.add(
                AiToolTraceItem(
                    id = t.optString("id", "tool_$i"),
                    name = t.optString("name", ""),
                    labelUz = t.optString("labelUz", t.optString("name", "")),
                    status = t.optString("status", "ok"),
                    summary = t.optString("summary", ""),
                    durationMs = t.optLong("durationMs", 0L)
                )
            )
        }

        val actionList = mutableListOf<AiActionDirective>()
        val actionArr = json.optJSONArray("actions") ?: JSONArray()
        for (i in 0 until actionArr.length()) {
            val a = actionArr.optJSONObject(i) ?: continue
            actionList.add(
                AiActionDirective(
                    id = a.optString("id", "act_$i"),
                    type = a.optString("type", "navigate"),
                    targetTab = a.optString("targetTab", "home"),
                    label = a.optString("label", "Ochish"),
                    subtitle = a.optString("subtitle", "")
                )
            )
        }

        val sourceList = mutableListOf<AiSourceCitation>()
        val sourceArr = json.optJSONArray("sources") ?: JSONArray()
        for (i in 0 until sourceArr.length()) {
            val s = sourceArr.optJSONObject(i) ?: continue
            sourceList.add(
                AiSourceCitation(
                    type = s.optString("type", "manba"),
                    title = s.optString("title", ""),
                    subtitle = s.optString("subtitle", ""),
                    ref = s.optString("ref", "")
                )
            )
        }

        val escObj = json.optJSONObject("escalation")
        val escalation = if (escObj != null && escObj.optString("ticketId", "").isNotBlank()) {
            AiEscalationRecord(
                ticketId = escObj.optString("ticketId", ""),
                target = escObj.optString("target", "imam"),
                category = escObj.optString("category", ""),
                createdAt = escObj.optString("createdAt", "")
            )
        } else null

        val replyText = json.optString("reply", json.optString("answer", json.optString("text", "")))
        return AiAgentResponse(
            ok = json.optBoolean("success", replyText.isNotBlank()),
            reply = replyText,
            modelUsed = json.optString("modelUsed", json.optString("model", "")),
            routingMode = json.optString("routingMode", fallbackMode),
            reasoningTier = json.optString("reasoningTier", ""),
            toolTrace = traceList,
            actions = actionList,
            sources = sourceList,
            escalation = escalation,
            sensitiveFatwaDetected = json.optBoolean("sensitiveFatwaDetected", false),
            latencyMs = json.optLong("latencyMs", 0L)
        )
    }

    suspend fun askAiAgentV8(
        historyMessages: List<AiChatMessage>,
        languageCode: String,
        userId: String,
        userName: String,
        routingMode: AiRoutingMode,
        bearerToken: String? = null
    ): AiAgentResponse {
        val msgArray = JSONArray()
        historyMessages.takeLast(14).forEach { msg ->
            msgArray.put(
                JSONObject().apply {
                    put("role", if (msg.role == "assistant") "assistant" else "user")
                    put("content", msg.text)
                }
            )
        }
        val body = JSONObject().apply {
            put("messages", msgArray)
            put("locale", languageCode)
            put("channel", "android")
            put("platform", "android")
            put("userId", userId)
            put("userName", userName)
            put("routingMode", routingMode.apiValue)
            put("stream", false)
        }
        val (code, json) = requestJson(
            method = "POST",
            path = "/api/agent/chat",
            body = body,
            bearerToken = bearerToken,
            extraHeaders = mapOf("x-asaka-user-id" to userId),
            timeoutMs = 30_000
        )
        if (code == 403 && json != null) {
            val entitlementMsg = json.optJSONObject("entitlement")?.optString("messageUz", "") ?: ""
            val err = entitlementMsg.ifBlank {
                json.optString("error", "AI Agent bepul limiti tugadi. Premium obunani faollashtiring.")
            }
            return AiAgentResponse(
                ok = false,
                reply = err,
                entitlementBlocked = true,
                errorMessage = err
            )
        }
        if (code == 200 && json != null) {
            val parsed = parseAiAgentResponseJson(json, routingMode.apiValue)
            if (parsed.reply.isNotBlank()) return parsed
        }
        return AiAgentResponse(
            ok = false,
            reply = "",
            errorMessage = json?.optString("error", "AI Agent bilan bogʻlanib boʻlmadi.") ?: "Internet aloqasini tekshiring."
        )
    }

    suspend fun fetchAiConversations(userId: String, bearerToken: String?): List<AiConversationSummary> {
        val encoded = URLEncoder.encode(userId, "UTF-8")
        val (code, json) = requestJson(
            "GET",
            "/api/ai/conversations?userId=$encoded",
            bearerToken = bearerToken,
            extraHeaders = mapOf("x-asaka-user-id" to userId)
        )
        if (code != 200 || json == null) return emptyList()
        val arr = json.optJSONArray("conversations") ?: return emptyList()
        val out = mutableListOf<AiConversationSummary>()
        for (i in 0 until arr.length()) {
            val c = arr.optJSONObject(i) ?: continue
            val msgs = mutableListOf<AiChatMessage>()
            val mArr = c.optJSONArray("messages") ?: JSONArray()
            for (j in 0 until mArr.length()) {
                val m = mArr.optJSONObject(j) ?: continue
                msgs.add(
                    AiChatMessage(
                        id = m.optString("id", "conv_${i}_$j"),
                        role = m.optString("role", "user"),
                        text = m.optString("text", m.optString("content", ""))
                    )
                )
            }
            out.add(
                AiConversationSummary(
                    id = c.optString("id", ""),
                    userId = c.optString("userId", userId),
                    title = c.optString("title", "Suhbat"),
                    locale = c.optString("locale", "uz-Latn"),
                    messages = msgs,
                    updatedAt = c.optString("updatedAt", "")
                )
            )
        }
        return out
    }

    suspend fun saveAiConversation(
        userId: String,
        conversationId: String,
        title: String,
        locale: String,
        messages: List<AiChatMessage>,
        bearerToken: String?
    ): Boolean {
        val msgArray = JSONArray()
        messages.takeLast(60).forEach { m ->
            msgArray.put(
                JSONObject().apply {
                    put("id", m.id)
                    put("role", m.role)
                    put("content", m.text)
                    put("text", m.text)
                }
            )
        }
        val body = JSONObject().apply {
            put("userId", userId)
            put("conversation", JSONObject().apply {
                put("id", conversationId)
                put("userId", userId)
                put("title", title.take(120))
                put("locale", locale)
                put("messages", msgArray)
            })
        }
        val (code, json) = requestJson(
            "POST",
            "/api/ai/conversations",
            body,
            bearerToken = bearerToken,
            extraHeaders = mapOf("x-asaka-user-id" to userId)
        )
        return code in 200..299 && json?.optBoolean("success", false) == true
    }

    suspend fun deleteAiConversation(userId: String, conversationId: String, bearerToken: String?): Boolean {
        val encId = URLEncoder.encode(conversationId, "UTF-8")
        val encUid = URLEncoder.encode(userId, "UTF-8")
        val (code, json) = requestJson(
            "DELETE",
            "/api/ai/conversations/$encId?userId=$encUid",
            bearerToken = bearerToken,
            extraHeaders = mapOf("x-asaka-user-id" to userId)
        )
        return code in 200..299 && json?.optBoolean("success", false) == true
    }

    // =========================================================================
    // 3. COMMUNITY v8 (/api/community/*)
    // =========================================================================

    fun parseCommunityGroupJson(g: JSONObject): CommunityGroupV8 {
        return CommunityGroupV8(
            id = g.optString("id", ""),
            title = g.optString("title", g.optString("name", "")),
            description = g.optString("description", ""),
            kind = g.optString("kind", g.optString("type", "public")),
            memberCount = g.optInt("memberCount", g.optInt("membersCount", 0)),
            unreadCount = g.optInt("unreadCount", 0),
            isJoined = g.optBoolean("isJoined", true),
            pinnedMessageId = g.optString("pinnedMessageId", "").ifBlank { null },
            pinnedText = g.optString("pinnedText", "").ifBlank { null },
            lastMessagePreview = g.optString("lastMessagePreview", "")
        )
    }

    fun parseCommunityMessageJson(m: JSONObject, myUserId: String = ""): CommunityMessageV8 {
        val reactions = mutableListOf<CommunityReactionV8>()
        val rObj = m.optJSONObject("reactions")
        val rArr = m.optJSONArray("reactions")
        if (rObj != null) {
            val keys = rObj.keys()
            while (keys.hasNext()) {
                val emoji = keys.next()
                val usersArr = rObj.optJSONArray(emoji)
                val count = usersArr?.length() ?: rObj.optInt(emoji, 0)
                var byMe = false
                if (usersArr != null && myUserId.isNotBlank()) {
                    for (k in 0 until usersArr.length()) {
                        if (usersArr.optString(k) == myUserId) {
                            byMe = true
                            break
                        }
                    }
                }
                if (count > 0) {
                    reactions.add(CommunityReactionV8(emoji = emoji, count = count, reactedByMe = byMe))
                }
            }
        } else if (rArr != null) {
            for (i in 0 until rArr.length()) {
                val r = rArr.optJSONObject(i) ?: continue
                reactions.add(
                    CommunityReactionV8(
                        emoji = r.optString("emoji", "👍"),
                        count = r.optInt("count", 1),
                        reactedByMe = r.optBoolean("reactedByMe", false)
                    )
                )
            }
        }
        return CommunityMessageV8(
            id = m.optString("id", ""),
            groupId = m.optString("groupId", ""),
            senderId = m.optString("senderId", m.optString("userId", "")),
            senderName = m.optString("senderName", m.optString("displayName", "Aʼzo")),
            senderRole = m.optString("senderRole", m.optString("staffRole", "")),
            text = m.optString("text", ""),
            replyToId = m.optString("replyToId", "").ifBlank { null },
            replyToPreview = m.optString("replyToPreview", "").ifBlank { null },
            createdAt = m.optString("createdAt", ""),
            editedAt = m.optString("editedAt", "").ifBlank { null },
            isPinned = m.optBoolean("isPinned", false),
            isDeleted = m.optBoolean("isDeleted", false),
            reactions = reactions
        )
    }

    fun parseCommunityStoryJson(s: JSONObject, myUserId: String = ""): CommunityStoryV8 {
        val rawMedia = s.optString("mediaUrl", "")
        val resolvedMedia = if (rawMedia.startsWith("/")) "$primaryBaseUrl$rawMedia" else rawMedia
        val viewers = s.optJSONArray("viewerIds")
        var viewed = s.optBoolean("viewedByMe", false)
        if (!viewed && viewers != null && myUserId.isNotBlank()) {
            for (i in 0 until viewers.length()) {
                if (viewers.optString(i) == myUserId) {
                    viewed = true
                    break
                }
            }
        }
        return CommunityStoryV8(
            id = s.optString("id", ""),
            authorId = s.optString("authorId", ""),
            authorName = s.optString("authorName", "ASAKA ZIYO"),
            title = s.optString("title", s.optString("authorName", "Hikoya")),
            caption = s.optString("caption", s.optString("text", "")),
            mediaUrl = resolvedMedia,
            viewsCount = s.optInt("viewsCount", viewers?.length() ?: 0),
            likesCount = s.optInt("likesCount", 0),
            viewedByMe = viewed,
            createdAt = s.optString("createdAt", "")
        )
    }

    fun parseCommunityLeaderboardJson(json: JSONObject): List<CommunityLeaderboardItemV8> {
        val arr = json.optJSONArray("items") ?: return emptyList()
        val out = mutableListOf<CommunityLeaderboardItemV8>()
        for (i in 0 until arr.length()) {
            val l = arr.optJSONObject(i) ?: continue
            out.add(
                CommunityLeaderboardItemV8(
                    rank = l.optInt("rank", i + 1),
                    userId = l.optString("userId", ""),
                    displayName = l.optString("displayName", "Aʼzo"),
                    score = l.optInt("score", l.optInt("points", 0)),
                    messagesCount = l.optInt("messagesCount", 0),
                    badgeTitle = l.optString("badgeTitle", l.optString("rankTitle", ""))
                )
            )
        }
        return out
    }

    suspend fun fetchCommunityBootstrap(
        userId: String,
        displayName: String,
        bearerToken: String?
    ): Pair<List<CommunityGroupV8>, List<CommunityEventV8>> {
        val (code, json) = requestJson(
            "GET",
            "/api/community/bootstrap",
            bearerToken = bearerToken,
            extraHeaders = communityHeaders(userId, displayName, bearerToken)
        )
        if (code != 200 || json == null) return emptyList<CommunityGroupV8>() to emptyList()

        val groups = mutableListOf<CommunityGroupV8>()
        val gArr = json.optJSONArray("groups") ?: JSONArray()
        for (i in 0 until gArr.length()) {
            gArr.optJSONObject(i)?.let { groups.add(parseCommunityGroupJson(it)) }
        }

        val events = mutableListOf<CommunityEventV8>()
        val eArr = json.optJSONArray("events") ?: JSONArray()
        for (i in 0 until eArr.length()) {
            val ev = eArr.optJSONObject(i) ?: continue
            events.add(
                CommunityEventV8(
                    id = ev.optString("id", ""),
                    title = ev.optString("title", ""),
                    description = ev.optString("description", ""),
                    location = ev.optString("location", ""),
                    startsAt = ev.optString("startsAt", ""),
                    rsvpCount = ev.optInt("rsvpCount", 0),
                    myRsvp = ev.optString("myRsvp", "none")
                )
            )
        }
        return groups to events
    }

    suspend fun fetchCommunityMessages(
        groupId: String,
        userId: String,
        displayName: String,
        bearerToken: String?
    ): List<CommunityMessageV8> {
        val enc = URLEncoder.encode(groupId, "UTF-8")
        val (code, json) = requestJson(
            "GET",
            "/api/community/groups/$enc/messages?limit=60",
            bearerToken = bearerToken,
            extraHeaders = communityHeaders(userId, displayName, bearerToken)
        )
        if (code != 200 || json == null) return emptyList()
        val arr = json.optJSONArray("messages") ?: json.optJSONArray("items") ?: return emptyList()
        val out = mutableListOf<CommunityMessageV8>()
        for (i in 0 until arr.length()) {
            arr.optJSONObject(i)?.let { out.add(parseCommunityMessageJson(it, userId)) }
        }
        return out
    }

    suspend fun sendCommunityMessage(
        groupId: String,
        text: String,
        replyToId: String? = null,
        userId: String,
        displayName: String,
        bearerToken: String?
    ): Pair<CommunityMessageV8?, String?> {
        val enc = URLEncoder.encode(groupId, "UTF-8")
        val body = JSONObject().apply {
            put("text", text.trim())
            if (!replyToId.isNullOrBlank()) put("replyToId", replyToId)
        }
        val (code, json) = requestJson(
            "POST",
            "/api/community/groups/$enc/messages",
            body = body,
            bearerToken = bearerToken,
            extraHeaders = communityHeaders(userId, displayName, bearerToken)
        )
        if (code in 200..299 && json != null) {
            val msgObj = json.optJSONObject("message")
            if (msgObj != null) return parseCommunityMessageJson(msgObj, userId) to null
        }
        return null to (json?.optString("error", "Xabar yuborilmadi") ?: "Tarmoq xatoligi")
    }

    suspend fun editCommunityMessage(
        messageId: String,
        newText: String,
        userId: String,
        displayName: String,
        bearerToken: String?
    ): Boolean {
        val enc = URLEncoder.encode(messageId, "UTF-8")
        val body = JSONObject().apply { put("text", newText.trim()) }
        val (code, json) = requestJson(
            "PATCH",
            "/api/community/messages/$enc",
            body = body,
            bearerToken = bearerToken,
            extraHeaders = communityHeaders(userId, displayName, bearerToken)
        )
        return code in 200..299 && json?.optBoolean("ok", false) == true
    }

    suspend fun deleteCommunityMessage(
        messageId: String,
        userId: String,
        displayName: String,
        bearerToken: String?
    ): Boolean {
        val enc = URLEncoder.encode(messageId, "UTF-8")
        val (code, json) = requestJson(
            "DELETE",
            "/api/community/messages/$enc",
            bearerToken = bearerToken,
            extraHeaders = communityHeaders(userId, displayName, bearerToken)
        )
        return code in 200..299 && json?.optBoolean("ok", true) == true
    }

    suspend fun toggleCommunityReaction(
        messageId: String,
        emoji: String,
        userId: String,
        displayName: String,
        bearerToken: String?
    ): CommunityMessageV8? {
        val enc = URLEncoder.encode(messageId, "UTF-8")
        val body = JSONObject().apply { put("emoji", emoji) }
        val (code, json) = requestJson(
            "POST",
            "/api/community/messages/$enc/react",
            body = body,
            bearerToken = bearerToken,
            extraHeaders = communityHeaders(userId, displayName, bearerToken)
        )
        val msgObj = if (code in 200..299) json?.optJSONObject("message") else null
        return msgObj?.let { parseCommunityMessageJson(it, userId) }
    }

    suspend fun joinCommunityGroup(
        groupId: String,
        userId: String,
        displayName: String,
        bearerToken: String?
    ): Boolean {
        val enc = URLEncoder.encode(groupId, "UTF-8")
        val (code, _) = requestJson(
            "POST",
            "/api/community/groups/$enc/join",
            JSONObject(),
            bearerToken = bearerToken,
            extraHeaders = communityHeaders(userId, displayName, bearerToken)
        )
        return code in 200..299
    }

    suspend fun openDirectMessage(
        targetUserId: String,
        userId: String,
        displayName: String,
        bearerToken: String?
    ): CommunityGroupV8? {
        val body = JSONObject().apply { put("targetUserId", targetUserId) }
        val (code, json) = requestJson(
            "POST",
            "/api/community/dm/open",
            body = body,
            bearerToken = bearerToken,
            extraHeaders = communityHeaders(userId, displayName, bearerToken)
        )
        val g = if (code in 200..299) json?.optJSONObject("group") else null
        return g?.let { parseCommunityGroupJson(it) }
    }

    suspend fun fetchCommunityStories(
        userId: String,
        displayName: String,
        bearerToken: String?
    ): List<CommunityStoryV8> {
        val (code, json) = requestJson(
            "GET",
            "/api/community/stories",
            bearerToken = bearerToken,
            extraHeaders = communityHeaders(userId, displayName, bearerToken)
        )
        if (code != 200 || json == null) return emptyList()
        val arr = json.optJSONArray("stories") ?: json.optJSONArray("items") ?: return emptyList()
        val out = mutableListOf<CommunityStoryV8>()
        for (i in 0 until arr.length()) {
            arr.optJSONObject(i)?.let { out.add(parseCommunityStoryJson(it, userId)) }
        }
        return out
    }

    suspend fun viewOrReactStory(
        storyId: String,
        action: String, // view | react
        emoji: String = "❤️",
        userId: String,
        displayName: String,
        bearerToken: String?
    ): CommunityStoryV8? {
        val enc = URLEncoder.encode(storyId, "UTF-8")
        val body = JSONObject().apply { if (action == "react") put("emoji", emoji) }
        val (code, json) = requestJson(
            "POST",
            "/api/community/stories/$enc/$action",
            body = body,
            bearerToken = bearerToken,
            extraHeaders = communityHeaders(userId, displayName, bearerToken)
        )
        val st = if (code in 200..299) json?.optJSONObject("story") else null
        return st?.let { parseCommunityStoryJson(it, userId) }
    }

    suspend fun fetchCommunityDirectory(
        search: String,
        userId: String,
        displayName: String,
        bearerToken: String?
    ): List<CommunityProfileV8> {
        val encQ = URLEncoder.encode(search.trim(), "UTF-8")
        val (code, json) = requestJson(
            "GET",
            "/api/community/users?search=$encQ",
            bearerToken = bearerToken,
            extraHeaders = communityHeaders(userId, displayName, bearerToken)
        )
        if (code != 200 || json == null) return emptyList()
        val arr = json.optJSONArray("items") ?: return emptyList()
        val out = mutableListOf<CommunityProfileV8>()
        for (i in 0 until arr.length()) {
            val p = arr.optJSONObject(i) ?: continue
            out.add(
                CommunityProfileV8(
                    userId = p.optString("userId", ""),
                    displayName = p.optString("displayName", "Aʼzo"),
                    username = p.optString("username", ""),
                    bio = p.optString("bio", ""),
                    avatarUrl = p.optString("avatarUrl", ""),
                    rankTitle = p.optString("rankTitle", ""),
                    score = p.optInt("score", 0),
                    messagesCount = p.optInt("messagesCount", 0),
                    followersCount = p.optInt("followersCount", 0),
                    followingCount = p.optInt("followingCount", 0),
                    isFollowing = p.optBoolean("isFollowing", false),
                    isBlocked = p.optBoolean("isBlocked", false),
                    isStaffAdmin = p.optBoolean("isStaffAdmin", false),
                    staffRole = p.optString("staffRole", "")
                )
            )
        }
        return out
    }

    suspend fun toggleFollowOrBlockUser(
        targetUserId: String,
        action: String, // follow | block
        userId: String,
        displayName: String,
        bearerToken: String?
    ): Boolean {
        val enc = URLEncoder.encode(targetUserId, "UTF-8")
        val (code, json) = requestJson(
            "POST",
            "/api/community/users/$enc/$action",
            JSONObject(),
            bearerToken = bearerToken,
            extraHeaders = communityHeaders(userId, displayName, bearerToken)
        )
        return code in 200..299 && json?.optBoolean("ok", false) == true
    }

    suspend fun fetchCommunityLeaderboard(
        period: String = "all_time",
        category: String = "most_active"
    ): List<CommunityLeaderboardItemV8> {
        val (code, json) = requestJson(
            "GET",
            "/api/community/leaderboard?period=${URLEncoder.encode(period, "UTF-8")}&category=${URLEncoder.encode(category, "UTF-8")}"
        )
        if (code != 200 || json == null) return emptyList()
        return parseCommunityLeaderboardJson(json)
    }

    suspend fun rsvpCommunityEvent(
        eventId: String,
        userId: String,
        displayName: String,
        bearerToken: String?
    ): Boolean {
        val enc = URLEncoder.encode(eventId, "UTF-8")
        val (code, json) = requestJson(
            "POST",
            "/api/community/events/$enc/rsvp",
            JSONObject(),
            bearerToken = bearerToken,
            extraHeaders = communityHeaders(userId, displayName, bearerToken)
        )
        return code in 200..299 && json?.optBoolean("ok", false) == true
    }

    suspend fun submitCommunityReport(
        targetType: String,
        targetId: String,
        reason: String,
        userId: String,
        displayName: String,
        bearerToken: String?
    ): Boolean {
        val body = JSONObject().apply {
            put("targetType", targetType)
            put("targetId", targetId)
            put("reason", reason.ifBlank { "Moderatsiya tekshiruvi" })
        }
        val (code, json) = requestJson(
            "POST",
            "/api/community/reports",
            body = body,
            bearerToken = bearerToken,
            extraHeaders = communityHeaders(userId, displayName, bearerToken)
        )
        return code in 200..299 && json?.optBoolean("ok", false) == true
    }

    // =========================================================================
    // 4. EDITORIAL MEDIA PORTAL v8 (/api/editorial/*)
    // =========================================================================

    private fun resolveMediaUrl(raw: String): String {
        val trimmed = raw.trim()
        return when {
            trimmed.startsWith("/") -> "$primaryBaseUrl$trimmed"
            else -> trimmed
        }
    }

    fun parseLentaJson(json: JSONObject): List<EditorialLentaItem> {
        val arr = json.optJSONArray("items") ?: return emptyList()
        val out = mutableListOf<EditorialLentaItem>()
        for (i in 0 until arr.length()) {
            val it = arr.optJSONObject(i) ?: continue
            out.add(
                EditorialLentaItem(
                    id = it.optString("id", "lenta_$i"),
                    kind = it.optString("kind", "article"),
                    slug = it.optString("slug", it.optString("id", "")),
                    title = it.optString("title", it.optString("titleUz", "")),
                    summary = it.optString("summary", it.optString("excerpt", "")),
                    categoryName = it.optString("categoryName", it.optString("category", "")),
                    coverUrl = resolveMediaUrl(it.optString("coverUrl", it.optString("thumbnailUrl", ""))),
                    mediaUrl = resolveMediaUrl(it.optString("mediaUrl", it.optString("audioUrl", it.optString("videoUrl", "")))),
                    publishedAt = it.optString("publishedAt", it.optString("createdAt", "")),
                    viewsCount = it.optInt("viewsCount", 0),
                    likesCount = it.optInt("likesCount", 0)
                )
            )
        }
        return out
    }

    fun parseSocialPostsJson(json: JSONObject): List<EditorialSocialPost> {
        val arr = json.optJSONArray("items") ?: json.optJSONArray("posts") ?: return emptyList()
        val out = mutableListOf<EditorialSocialPost>()
        for (i in 0 until arr.length()) {
            val p = arr.optJSONObject(i) ?: continue
            out.add(
                EditorialSocialPost(
                    id = p.optString("id", "post_$i"),
                    platform = p.optString("platform", "telegram"),
                    contentType = p.optString("contentType", "post"),
                    title = p.optString("title", p.optString("caption", "").take(60)),
                    caption = p.optString("caption", p.optString("description", "")),
                    externalUrl = p.optString("externalUrl", p.optString("sourceUrl", p.optString("url", ""))),
                    thumbnailUrl = resolveMediaUrl(p.optString("thumbnailUrl", p.optString("coverUrl", ""))),
                    publishedAt = p.optString("publishedAt", p.optString("createdAt", "")),
                    viewsCount = p.optInt("viewsCount", 0)
                )
            )
        }
        return out
    }

    fun parseReelsJson(json: JSONObject): List<EditorialReelItem> {
        val arr = json.optJSONArray("items") ?: json.optJSONArray("reels") ?: return emptyList()
        val out = mutableListOf<EditorialReelItem>()
        for (i in 0 until arr.length()) {
            val r = arr.optJSONObject(i) ?: continue
            out.add(
                EditorialReelItem(
                    id = r.optString("id", "reel_$i"),
                    slug = r.optString("slug", r.optString("id", "")),
                    title = r.optString("title", ""),
                    description = r.optString("description", r.optString("summary", "")),
                    videoUrl = resolveMediaUrl(r.optString("videoUrl", r.optString("mediaUrl", ""))),
                    thumbnailUrl = resolveMediaUrl(r.optString("thumbnailUrl", r.optString("coverUrl", ""))),
                    durationSec = r.optInt("durationSeconds", r.optInt("durationSec", 0)),
                    viewsCount = r.optInt("viewsCount", 0),
                    likesCount = r.optInt("likesCount", 0)
                )
            )
        }
        return out
    }

    fun parseGalleriesJson(json: JSONObject): List<EditorialGalleryItem> {
        val arr = json.optJSONArray("items") ?: json.optJSONArray("galleries") ?: return emptyList()
        val out = mutableListOf<EditorialGalleryItem>()
        for (i in 0 until arr.length()) {
            val g = arr.optJSONObject(i) ?: continue
            val imgs = mutableListOf<String>()
            val iArr = g.optJSONArray("images") ?: g.optJSONArray("items") ?: JSONArray()
            for (j in 0 until iArr.length()) {
                val obj = iArr.optJSONObject(j)
                val u = if (obj != null) obj.optString("url", obj.optString("imageUrl", "")) else iArr.optString(j, "")
                if (u.isNotBlank()) imgs.add(resolveMediaUrl(u))
            }
            out.add(
                EditorialGalleryItem(
                    id = g.optString("id", "gal_$i"),
                    slug = g.optString("slug", g.optString("id", "")),
                    title = g.optString("title", ""),
                    description = g.optString("description", ""),
                    kind = g.optString("kind", "gallery"),
                    coverUrl = resolveMediaUrl(g.optString("coverUrl", imgs.firstOrNull() ?: "")),
                    imageUrls = imgs,
                    publishedAt = g.optString("publishedAt", "")
                )
            )
        }
        return out
    }

    fun parseEditorialAudioJson(json: JSONObject): List<EditorialAudioItem> {
        val arr = json.optJSONArray("items") ?: json.optJSONArray("audio") ?: return emptyList()
        val out = mutableListOf<EditorialAudioItem>()
        for (i in 0 until arr.length()) {
            val a = arr.optJSONObject(i) ?: continue
            out.add(
                EditorialAudioItem(
                    id = a.optString("id", "eaudio_$i"),
                    slug = a.optString("slug", a.optString("id", "")),
                    title = a.optString("title", ""),
                    speaker = a.optString("speaker", a.optString("authorName", "ASAKA ZIYO")),
                    summary = a.optString("summary", a.optString("description", "")),
                    audioUrl = resolveMediaUrl(a.optString("audioUrl", a.optString("streamUrl", ""))),
                    durationSec = a.optInt("durationSeconds", a.optInt("durationSec", 0)),
                    categoryName = a.optString("categoryName", "")
                )
            )
        }
        return out
    }

    suspend fun fetchEditorialLenta(filter: String = "all", search: String = ""): List<EditorialLentaItem> {
        val qFilter = URLEncoder.encode(filter, "UTF-8")
        val qSearch = URLEncoder.encode(search, "UTF-8")
        val (code, json) = requestJson("GET", "/api/editorial/lenta?filter=$qFilter&search=$qSearch&limit=24")
        if (code != 200 || json == null) return emptyList()
        return parseLentaJson(json)
    }

    suspend fun fetchSocialPosts(platform: String = "all"): List<EditorialSocialPost> {
        val qPlat = URLEncoder.encode(platform, "UTF-8")
        val (code, json) = requestJson("GET", "/api/editorial/posts?platform=$qPlat&limit=24")
        if (code != 200 || json == null) return emptyList()
        return parseSocialPostsJson(json)
    }

    suspend fun fetchEditorialReels(): List<EditorialReelItem> {
        val (code, json) = requestJson("GET", "/api/editorial/reels")
        if (code != 200 || json == null) return emptyList()
        return parseReelsJson(json)
    }

    suspend fun fetchEditorialGalleries(): List<EditorialGalleryItem> {
        val (code, json) = requestJson("GET", "/api/editorial/galleries")
        if (code != 200 || json == null) return emptyList()
        return parseGalleriesJson(json)
    }

    suspend fun fetchEditorialAudio(): List<EditorialAudioItem> {
        val (code, json) = requestJson("GET", "/api/editorial/audio")
        if (code != 200 || json == null) return emptyList()
        return parseEditorialAudioJson(json)
    }

    suspend fun recordEditorialEngage(kind: String, action: String, idOrSlug: String): Boolean {
        val body = JSONObject().apply {
            put("kind", kind)
            put("action", action)
            put("idOrSlug", idOrSlug)
            put("source", "android")
        }
        val (code, _) = requestJson("POST", "/api/editorial/engage", body)
        return code in 200..299
    }

    suspend fun registerEditorialEvent(slug: String, attendeeKey: String): Pair<Boolean, String> {
        val enc = URLEncoder.encode(slug, "UTF-8")
        val body = JSONObject().apply { put("attendeeKey", attendeeKey) }
        val (code, json) = requestJson("POST", "/api/editorial/events/$enc/register", body)
        val ok = code in 200..299 && json?.optBoolean("ok", false) == true
        return ok to (json?.optString("message", "")?.ifBlank { json?.optString("error", "").orEmpty() } ?: "")
    }
}
