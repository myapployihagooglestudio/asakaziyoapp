package uz.asakaziyo.app.data

/**
 * ASAKA ZIYO v8.0.0 — Unified Auth, Community v8, Editorial Media & AI Agent Domain Models
 * Strictly typed data models matching Express backend routers (/api/auth, /api/community, /api/editorial, /api/agent).
 */

enum class AiRoutingMode(val apiValue: String) {
    AUTO("auto"),
    FAST("fast"),
    DEEP("deep")
}

data class AiToolTraceItem(
    val id: String,
    val name: String,
    val labelUz: String,
    val status: String, // ok | error
    val summary: String = "",
    val durationMs: Long = 0L
)

data class AiActionDirective(
    val id: String,
    val type: String, // navigate | open_prayer_city | open_quran | open_module
    val targetTab: String,
    val label: String,
    val subtitle: String = ""
)

data class AiSourceCitation(
    val type: String,
    val title: String,
    val subtitle: String = "",
    val ref: String = ""
)

data class AiEscalationRecord(
    val ticketId: String,
    val target: String,
    val category: String,
    val createdAt: String
)

data class AiAgentResponse(
    val ok: Boolean,
    val reply: String,
    val modelUsed: String = "",
    val routingMode: String = "auto",
    val reasoningTier: String = "",
    val toolTrace: List<AiToolTraceItem> = emptyList(),
    val actions: List<AiActionDirective> = emptyList(),
    val sources: List<AiSourceCitation> = emptyList(),
    val escalation: AiEscalationRecord? = null,
    val sensitiveFatwaDetected: Boolean = false,
    val latencyMs: Long = 0L,
    val entitlementBlocked: Boolean = false,
    val errorMessage: String = ""
)

data class AiConversationSummary(
    val id: String,
    val userId: String,
    val title: String,
    val locale: String = "uz-Latn",
    val messages: List<AiChatMessage> = emptyList(),
    val updatedAt: String = ""
)

data class UnifiedAuthSession(
    val isAuthenticated: Boolean = false,
    val subjectType: String = "guest", // guest | user | employee | firebase
    val userId: String = "",
    val username: String = "",
    val displayName: String = "",
    val email: String = "",
    val role: String = "user",
    val telegramId: String = "",
    val firebaseUid: String = "",
    val photoUrl: String = "",
    val sessionId: String = "",
    val accessToken: String = "",
    val refreshToken: String = "",
    val expiresAt: String = ""
) {
    val isStaffAdmin: Boolean
        get() = subjectType == "employee" || role in setOf("super_admin", "admin", "moderator", "imam", "qori", "editor")
}

data class PendingTelegramAuth(
    val token: String,
    val botUrl: String,
    val deepLink: String,
    val expiresAt: String = "",
    val status: String = "pending" // pending | confirmed | expired
)

data class UnifiedActiveSessionItem(
    val sessionId: String,
    val deviceLabel: String,
    val platform: String,
    val createdAt: String,
    val lastUsedAt: String,
    val expiresAt: String,
    val isCurrent: Boolean = false
)

data class BrandIntroConfig(
    val headlineUz: String = "ASAKA ZIYO",
    val subtitleUz: String = "Islomiy maʼrifat, Qurʼon, Namoz va Jamoa ekotizimi",
    val versionLabel: String = "v8.0.0"
)

// --- Community v8 (/api/community/*) ---

data class CommunityProfileV8(
    val userId: String,
    val displayName: String,
    val username: String = "",
    val bio: String = "",
    val avatarUrl: String = "",
    val rankTitle: String = "",
    val score: Int = 0,
    val messagesCount: Int = 0,
    val followersCount: Int = 0,
    val followingCount: Int = 0,
    val isFollowing: Boolean = false,
    val isBlocked: Boolean = false,
    val isStaffAdmin: Boolean = false,
    val staffRole: String = ""
)

data class CommunityGroupV8(
    val id: String,
    val title: String,
    val description: String = "",
    val kind: String = "public", // public | qa | study | masjid | dm
    val memberCount: Int = 0,
    val unreadCount: Int = 0,
    val isJoined: Boolean = true,
    val pinnedMessageId: String? = null,
    val pinnedText: String? = null,
    val lastMessagePreview: String = ""
)

data class CommunityReactionV8(
    val emoji: String,
    val count: Int,
    val reactedByMe: Boolean = false
)

data class CommunityMessageV8(
    val id: String,
    val groupId: String,
    val senderId: String,
    val senderName: String,
    val senderRole: String = "",
    val text: String,
    val replyToId: String? = null,
    val replyToPreview: String? = null,
    val createdAt: String = "",
    val editedAt: String? = null,
    val isPinned: Boolean = false,
    val isDeleted: Boolean = false,
    val reactions: List<CommunityReactionV8> = emptyList()
)

data class CommunityStoryV8(
    val id: String,
    val authorId: String,
    val authorName: String,
    val title: String,
    val caption: String = "",
    val mediaUrl: String = "",
    val viewsCount: Int = 0,
    val likesCount: Int = 0,
    val viewedByMe: Boolean = false,
    val createdAt: String = ""
)

data class CommunityLeaderboardItemV8(
    val rank: Int,
    val userId: String,
    val displayName: String,
    val score: Int,
    val messagesCount: Int = 0,
    val badgeTitle: String = ""
)

data class CommunityEventV8(
    val id: String,
    val title: String,
    val description: String = "",
    val location: String = "",
    val startsAt: String = "",
    val rsvpCount: Int = 0,
    val myRsvp: String = "none" // none | going | interested
)

// --- Editorial Media Portal v8 (/api/editorial/*) ---

data class EditorialLentaItem(
    val id: String,
    val kind: String, // article | news | audio | reel | gallery | announcement | event | social_post
    val slug: String,
    val title: String,
    val summary: String = "",
    val categoryName: String = "",
    val coverUrl: String = "",
    val mediaUrl: String = "",
    val publishedAt: String = "",
    val viewsCount: Int = 0,
    val likesCount: Int = 0
)

data class EditorialSocialPost(
    val id: String,
    val platform: String, // telegram | youtube | instagram | tiktok | web
    val contentType: String = "post",
    val title: String,
    val caption: String = "",
    val externalUrl: String = "",
    val thumbnailUrl: String = "",
    val publishedAt: String = "",
    val viewsCount: Int = 0
)

data class EditorialReelItem(
    val id: String,
    val slug: String,
    val title: String,
    val description: String = "",
    val videoUrl: String = "",
    val thumbnailUrl: String = "",
    val durationSec: Int = 0,
    val viewsCount: Int = 0,
    val likesCount: Int = 0
)

data class EditorialGalleryItem(
    val id: String,
    val slug: String,
    val title: String,
    val description: String = "",
    val kind: String = "gallery",
    val coverUrl: String = "",
    val imageUrls: List<String> = emptyList(),
    val publishedAt: String = ""
)

data class EditorialAudioItem(
    val id: String,
    val slug: String,
    val title: String,
    val speaker: String = "",
    val summary: String = "",
    val audioUrl: String = "",
    val durationSec: Int = 0,
    val categoryName: String = ""
)
