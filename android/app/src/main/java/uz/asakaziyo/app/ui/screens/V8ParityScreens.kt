package uz.asakaziyo.app.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material.icons.rounded.Audiotrack
import androidx.compose.material.icons.rounded.Block
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Devices
import androidx.compose.material.icons.rounded.DynamicFeed
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.EmojiEvents
import androidx.compose.material.icons.rounded.Event
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.FavoriteBorder
import androidx.compose.material.icons.rounded.Flag
import androidx.compose.material.icons.rounded.Forum
import androidx.compose.material.icons.rounded.Group
import androidx.compose.material.icons.rounded.Login
import androidx.compose.material.icons.rounded.Logout
import androidx.compose.material.icons.rounded.OpenInNew
import androidx.compose.material.icons.rounded.PersonAdd
import androidx.compose.material.icons.rounded.PhotoLibrary
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Reply
import androidx.compose.material.icons.rounded.Security
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material.icons.rounded.VideoLibrary
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import uz.asakaziyo.app.AsakaShareUtils
import uz.asakaziyo.app.data.CommunityMessageV8
import uz.asakaziyo.app.data.CommunityStoryV8
import uz.asakaziyo.app.i18n.LocalAsakaStrings
import uz.asakaziyo.app.ui.theme.AsakaGlassCard
import uz.asakaziyo.app.ui.theme.LocalAsakaColors
import uz.asakaziyo.app.viewmodel.AsakaAppViewModel
import uz.asakaziyo.app.viewmodel.AsakaUiState

@Composable
private fun V8TopBar(
    title: String,
    subtitle: String,
    onBack: () -> Unit,
    onRefresh: (() -> Unit)? = null
) {
    val palette = LocalAsakaColors.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 8.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        IconButton(onClick = onBack) {
            Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back", tint = palette.goldAccent)
        }
        Column(modifier = Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleMedium, color = palette.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(subtitle, style = MaterialTheme.typography.labelMedium, color = palette.textSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        if (onRefresh != null) {
            IconButton(onClick = onRefresh) {
                Icon(Icons.Rounded.Refresh, contentDescription = "Refresh", tint = palette.goldAccent)
            }
        }
    }
}

// =========================================================================
// 1. UNIFIED AUTH CARD & FULL SCREEN (Telegram, Firebase Email, Employee RBAC, Sessions)
// =========================================================================
@Composable
fun UnifiedAuthProfileCard(
    state: AsakaUiState,
    vm: AsakaAppViewModel
) {
    val palette = LocalAsakaColors.current
    val strings = LocalAsakaStrings.current
    val context = LocalContext.current
    val auth = state.unifiedAuth

    var authTab by remember { mutableStateOf("user") } // user | employee
    var empLogin by remember { mutableStateOf("") }
    var empPass by remember { mutableStateOf("") }
    var fbEmail by remember { mutableStateOf("") }
    var fbPass by remember { mutableStateOf("") }
    var fbRegister by remember { mutableStateOf(false) }
    var showSessions by remember { mutableStateOf(false) }
    var showDeleteDialog by remember { mutableStateOf(false) }
    var deleteConfirmWord by remember { mutableStateOf("") }

    AsakaGlassCard(elevated = true, borderColor = palette.emeraldAccent.copy(alpha = 0.55f)) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Rounded.Security, contentDescription = null, tint = palette.goldAccent)
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        strings.pick(
                            "Yagona Hisob & Kirish (v8 Auth)",
                            "Ягона Ҳисоб & Кириш (v8 Auth)",
                            "Единый Аккаунт и Вход (v8 Auth)",
                            "Unified Account & Sign-In (v8)"
                        ),
                        style = MaterialTheme.typography.titleSmall,
                        color = palette.goldAccent
                    )
                }
                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = if (state.isOnline) palette.emeraldSoftBg else palette.goldSoftBg
                ) {
                    Text(
                        text = if (state.isOnline) {
                            strings.pick("Onlayn", "Онлайн", "Онлайн", "Online")
                        } else {
                            strings.pick("Oflayn", "Офлайн", "Офлайн", "Offline")
                        },
                        style = MaterialTheme.typography.labelSmall,
                        color = if (state.isOnline) palette.emeraldAccent else palette.goldAccent,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                    )
                }
            }

            if (auth.isAuthenticated) {
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = palette.emeraldSoftBg,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            "${auth.displayName} (@${auth.username.ifBlank { auth.userId.take(12) }})",
                            style = MaterialTheme.typography.titleSmall,
                            color = palette.textPrimary,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            "${strings.pick("Turi", "Тури", "Тип", "Type")}: ${auth.subjectType.uppercase()} · ${strings.pick("Rol", "Рол", "Роль", "Role")}: ${auth.role}",
                            style = MaterialTheme.typography.labelMedium,
                            color = palette.emeraldAccent
                        )
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    if (auth.subjectType != "firebase") {
                        OutlinedButton(
                            onClick = {
                                showSessions = !showSessions
                                if (showSessions) vm.refreshActiveSessionsList()
                            },
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Rounded.Devices, contentDescription = null, tint = palette.goldAccent, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(
                                strings.pick("Sessiyalar", "Сессиялар", "Сессии", "Sessions"),
                                color = palette.goldAccent
                            )
                        }
                    }
                    OutlinedButton(
                        onClick = { vm.logoutUnifiedSession() },
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(Icons.Rounded.Logout, contentDescription = null, tint = palette.danger, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(
                            strings.pick("Chiqish", "Чиқиш", "Выйти", "Sign Out"),
                            color = palette.danger
                        )
                    }
                }

                if (showSessions && state.activeSessions.isNotEmpty()) {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        state.activeSessions.forEach { sess ->
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = palette.glassSurfaceElevated,
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Row(
                                    modifier = Modifier.padding(10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            "${sess.deviceLabel} (${sess.platform})",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = palette.textPrimary,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                        Text(
                                            if (sess.isCurrent) strings.pick("Joriy qurilma", "Жорий қурилма", "Текущее устройство", "Current device")
                                            else sess.lastUsedAt.take(16),
                                            style = MaterialTheme.typography.labelSmall,
                                            color = if (sess.isCurrent) palette.emeraldAccent else palette.textMuted
                                        )
                                    }
                                    if (!sess.isCurrent) {
                                        TextButton(onClick = { vm.revokeUnifiedSession(sess.sessionId) }) {
                                            Text(strings.pick("Bekor", "Бекор", "Отозвать", "Revoke"), color = palette.danger)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                if (auth.subjectType == "user") {
                    TextButton(onClick = { showDeleteDialog = true }) {
                        Text(
                            strings.pick(
                                "Hisobni butunlay oʻchirish",
                                "Ҳисобни бутунлай ўчириш",
                                "Удалить аккаунт навсегда",
                                "Delete account permanently"
                            ),
                            color = palette.danger
                        )
                    }
                }
            } else {
                // Switch between Regular User & Employee RBAC
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    listOf(
                        "user" to strings.pick("Foydalanuvchi", "Фойдаланувчи", "Пользователь", "User"),
                        "employee" to strings.pick("Xodim / Admin", "Ходим / Админ", "Сотрудник", "Staff RBAC")
                    ).forEach { (id, label) ->
                        val active = authTab == id
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = if (active) palette.goldSoftBg else palette.glassSurface,
                            border = BorderStroke(1.dp, if (active) palette.goldAccent else palette.luminousBorder),
                            modifier = Modifier.weight(1f).clickable { authTab = id }
                        ) {
                            Text(
                                label,
                                style = MaterialTheme.typography.labelMedium,
                                color = if (active) palette.goldAccent else palette.textSecondary,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp)
                            )
                        }
                    }
                }

                if (authTab == "user") {
                    val pendingTg = state.pendingTelegramAuth
                    if (pendingTg != null) {
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = palette.goldSoftBg,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text(
                                    strings.pick(
                                        "Telegram botda «Start» tugmasini bosing — ilova avtomatik tasdiqlaydi...",
                                        "Telegram ботда «Start» тугмасини босинг — илова автоматик тасдиқлайди...",
                                        "Нажмите «Start» в Telegram-боте — вход подтвердится автоматически...",
                                        "Press Start in the Telegram bot — app will auto-confirm..."
                                    ),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = palette.textPrimary
                                )
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    if (pendingTg.deepLink.isNotBlank()) {
                                        Button(
                                            onClick = {
                                                try {
                                                    context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(pendingTg.deepLink)))
                                                } catch (_: Exception) {}
                                            },
                                            colors = ButtonDefaults.buttonColors(containerColor = palette.goldAccent, contentColor = Color(0xFF031814))
                                        ) {
                                            Text(strings.pick("Botni ochish", "Ботни очиш", "Открыть бот", "Open Bot"))
                                        }
                                    }
                                    OutlinedButton(onClick = { vm.cancelTelegramLogin() }) {
                                        Text(strings.pick("Bekor", "Бекор", "Отмена", "Cancel"), color = palette.danger)
                                    }
                                }
                            }
                        }
                    } else {
                        Button(
                            onClick = {
                                vm.startTelegramLogin { url ->
                                    try {
                                        context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                                    } catch (_: Exception) {}
                                }
                            },
                            enabled = !state.isAuthenticating,
                            colors = ButtonDefaults.buttonColors(containerColor = palette.goldAccent, contentColor = Color(0xFF031814)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Icon(Icons.Rounded.Login, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                strings.pick(
                                    "Telegram orqali bir marta bosib kirish",
                                    "Telegram орқали бир марта босиб кириш",
                                    "Войти через Telegram в 1 клик",
                                    "Sign in with Telegram (1-Tap)"
                                )
                            )
                        }
                    }

                    // Optional Firebase Auth section
                    if (vm.isFirebaseConfigured()) {
                        OutlinedTextField(
                            value = fbEmail,
                            onValueChange = { fbEmail = it },
                            label = { Text(strings.pick("Email (Firebase)", "Email (Firebase)", "Email (Firebase)", "Email (Firebase)")) },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        OutlinedTextField(
                            value = fbPass,
                            onValueChange = { fbPass = it },
                            label = { Text(strings.pick("Parol", "Парол", "Пароль", "Password")) },
                            visualTransformation = PasswordVisualTransformation(),
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                            Button(
                                onClick = { vm.signInWithFirebaseEmail(fbEmail, fbPass, fbRegister) },
                                enabled = !state.isAuthenticating,
                                modifier = Modifier.weight(1f)
                            ) {
                                Text(
                                    if (fbRegister) strings.pick("Roʻyxatdan oʻtish", "Рўйхатдан ўтиш", "Регистрация", "Register")
                                    else strings.pick("Email bilan kirish", "Email билан кириш", "Войти по Email", "Email Sign In")
                                )
                            }
                            TextButton(onClick = { fbRegister = !fbRegister }) {
                                Text(
                                    if (fbRegister) strings.pick("Kirish", "Кириш", "Войти", "Sign In")
                                    else strings.pick("Yangi hisob", "Янги ҳисоб", "Создать", "Sign Up"),
                                    color = palette.goldAccent
                                )
                            }
                        }
                    }
                } else {
                    OutlinedTextField(
                        value = empLogin,
                        onValueChange = { empLogin = it },
                        label = { Text(strings.pick("Xodim logini", "Ходим логини", "Логин сотрудника", "Staff Login ID")) },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = empPass,
                        onValueChange = { empPass = it },
                        label = { Text(strings.pick("Parol", "Парол", "Пароль", "Password")) },
                        visualTransformation = PasswordVisualTransformation(),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        Button(
                            onClick = { vm.loginEmployeeUnified(empLogin, empPass) },
                            enabled = !state.isAuthenticating,
                            colors = ButtonDefaults.buttonColors(containerColor = palette.goldAccent, contentColor = Color(0xFF031814)),
                            modifier = Modifier.weight(1f)
                        ) {
                            if (state.isAuthenticating) {
                                CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
                            } else {
                                Text(strings.pick("Kirish", "Кириш", "Войти", "Sign In"))
                            }
                        }
                        TextButton(onClick = { vm.requestEmployeePasswordReset(empLogin) }) {
                            Text(
                                strings.pick("Tiklash", "Тиклаш", "Сброс", "Reset"),
                                color = palette.emeraldAccent
                            )
                        }
                    }
                }
            }
        }
    }

    if (showDeleteDialog) {
        AlertDialog(
            onDismissRequest = { showDeleteDialog = false },
            title = {
                Text(strings.pick("Hisobni oʻchirish", "Ҳисобни ўчириш", "Удалить аккаунт", "Delete Account"))
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        strings.pick(
                            "Tasdiqlash uchun DELETE soʻzini kiriting:",
                            "Тасдиқлаш учун DELETE сўзини киритинг:",
                            "Введите DELETE для подтверждения:",
                            "Type DELETE to confirm permanent deletion:"
                        )
                    )
                    OutlinedTextField(
                        value = deleteConfirmWord,
                        onValueChange = { deleteConfirmWord = it },
                        singleLine = true
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        vm.deleteUnifiedAccount(deleteConfirmWord)
                        showDeleteDialog = false
                        deleteConfirmWord = ""
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = palette.danger)
                ) { Text("DELETE") }
            },
            dismissButton = {
                TextButton(onClick = { showDeleteDialog = false }) {
                    Text(strings.pick("Bekor", "Бекор", "Отмена", "Cancel"))
                }
            }
        )
    }
}

@Composable
fun UnifiedAuthFullScreen(
    state: AsakaUiState,
    vm: AsakaAppViewModel,
    onBack: () -> Unit
) {
    val strings = LocalAsakaStrings.current
    Column(modifier = Modifier.fillMaxSize()) {
        V8TopBar(
            title = strings.pick("Yagona Hisob & Sessiyalar", "Ягона Ҳисоб & Сессиялар", "Единый Аккаунт", "Unified Account"),
            subtitle = "Telegram · Firebase · Staff RBAC",
            onBack = onBack
        )
        LazyColumn(
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 110.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            item { UnifiedAuthProfileCard(state = state, vm = vm) }
        }
    }
}

// =========================================================================
// 2. COMMUNITY v8 SCREEN (Groups, Stories, Reactions, Replies, Directory, Leaderboard, Events)
// =========================================================================
@Composable
fun CommunityV8Screen(
    initialTab: String = "chat", // chat | directory | leaderboard | events
    state: AsakaUiState,
    vm: AsakaAppViewModel,
    onBack: () -> Unit
) {
    val palette = LocalAsakaColors.current
    val strings = LocalAsakaStrings.current
    var activeTab by remember(initialTab) {
        mutableStateOf(if (initialTab == "charity") "events" else initialTab)
    }
    var msgDraft by remember { mutableStateOf("") }
    var replyTarget by remember { mutableStateOf<CommunityMessageV8?>(null) }
    var editingMsg by remember { mutableStateOf<CommunityMessageV8?>(null) }
    var activeStory by remember { mutableStateOf<CommunityStoryV8?>(null) }
    var userSearch by remember { mutableStateOf("") }
    var leaderboardPeriod by remember { mutableStateOf("all_time") }

    LaunchedEffect(Unit) {
        if (state.communityGroups.isEmpty()) vm.loadCommunityV8()
    }

    val activeGroup = state.communityGroups.firstOrNull { it.id == state.activeGroupId }

    Column(modifier = Modifier.fillMaxSize()) {
        V8TopBar(
            title = strings.pick("Hamjamiyat v8 & Tadbirlar", "Ҳамжамият v8 & Тадбирлар", "Сообщество v8 и События", "Community v8 & Events"),
            subtitle = activeGroup?.title ?: strings.pick("Jonli muloqot, hikoyalar va reyting", "Жонли мулоқот, ҳикоялар ва рейтинг", "Чаты, истории и рейтинг", "Live groups, stories & leaderboard"),
            onBack = onBack,
            onRefresh = { vm.loadCommunityV8() }
        )

        // Sub-navigation tabs
        LazyRow(
            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            val tabs = listOf(
                Triple("chat", Icons.Rounded.Forum, strings.pick("Chatlar", "Чатлар", "Чаты", "Chats")),
                Triple("directory", Icons.Rounded.Group, strings.pick("Aʼzolar", "Аъзолар", "Участники", "Members")),
                Triple("leaderboard", Icons.Rounded.EmojiEvents, strings.pick("Reyting", "Рейтинг", "Рейтинг", "Leaderboard")),
                Triple("events", Icons.Rounded.Event, strings.pick("Tadbir & Xayriya", "Тадбир & Хайрия", "События", "Events & Charity"))
            )
            items(tabs) { (id, icon, lbl) ->
                val selected = activeTab == id
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = if (selected) palette.goldSoftBg else palette.glassSurface,
                    border = BorderStroke(1.dp, if (selected) palette.goldAccent else palette.luminousBorder),
                    modifier = Modifier.clickable { activeTab = id }
                ) {
                    Row(modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Icon(icon, contentDescription = null, tint = if (selected) palette.goldAccent else palette.textSecondary, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(lbl, color = if (selected) palette.goldAccent else palette.textSecondary, style = MaterialTheme.typography.labelMedium)
                    }
                }
            }
        }

        when (activeTab) {
            "chat" -> {
                // Stories Strip
                if (state.communityStories.isNotEmpty()) {
                    LazyRow(
                        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 6.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        items(state.communityStories, key = { it.id }) { st ->
                            Surface(
                                shape = RoundedCornerShape(14.dp),
                                color = palette.glassSurfaceElevated,
                                border = BorderStroke(1.5.dp, if (st.viewedByMe) palette.luminousBorder else palette.goldAccent),
                                modifier = Modifier.clickable {
                                    activeStory = st
                                    vm.openAndViewStory(st.id)
                                }
                            ) {
                                Column(modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)) {
                                    Text(st.authorName, style = MaterialTheme.typography.labelMedium, color = palette.goldAccent, fontWeight = FontWeight.Bold)
                                    Text(st.title, style = MaterialTheme.typography.bodySmall, color = palette.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                }
                            }
                        }
                    }
                }

                // Group switcher
                if (state.communityGroups.isNotEmpty()) {
                    LazyRow(
                        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 4.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        items(state.communityGroups, key = { it.id }) { g ->
                            val isSel = g.id == state.activeGroupId
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = if (isSel) palette.emeraldSoftBg else palette.glassSurface,
                                border = BorderStroke(1.dp, if (isSel) palette.emeraldAccent else palette.luminousBorder),
                                modifier = Modifier.clickable { vm.selectCommunityGroup(g.id) }
                            ) {
                                Text(
                                    text = if (g.unreadCount > 0) "${g.title} (${g.unreadCount})" else g.title,
                                    color = if (isSel) palette.emeraldAccent else palette.textSecondary,
                                    style = MaterialTheme.typography.labelMedium,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
                                )
                            }
                        }
                    }
                }

                // Pinned banner or Join prompt
                if (activeGroup != null && !activeGroup.pinnedText.isNullOrBlank()) {
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = palette.goldSoftBg,
                        modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp)
                    ) {
                        Text(
                            "📌 ${activeGroup.pinnedText}",
                            style = MaterialTheme.typography.labelMedium,
                            color = palette.goldAccent,
                            modifier = Modifier.padding(10.dp),
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }

                LazyColumn(
                    modifier = Modifier.weight(1f),
                    contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    if (activeGroup != null && !activeGroup.isJoined) {
                        item {
                            AsakaGlassCard(borderColor = palette.goldAccent) {
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Text(activeGroup.description.ifBlank { activeGroup.title }, modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodySmall, color = palette.textPrimary)
                                    Button(onClick = { vm.joinCommunityGroupV8(activeGroup.id) }) {
                                        Text(strings.pick("Qoʻshilish", "Қўшилиш", "Вступить", "Join"))
                                    }
                                }
                            }
                        }
                    }

                    if (state.communityMessagesV8.isEmpty() && !state.isLoadingCommunity) {
                        item {
                            AsakaGlassCard {
                                Text(
                                    strings.pick(
                                        "Hozircha bu guruhda xabarlar yoʻq. Birinchi boʻlib salom yoʻllang!",
                                        "Ҳозирча бу гуруҳда хабарлар йўқ.",
                                        "Пока нет сообщений. Напишите первым!",
                                        "No messages yet. Say Assalomu alaykum first!"
                                    ),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = palette.textSecondary
                                )
                            }
                        }
                    }

                    items(state.communityMessagesV8, key = { it.id }) { m ->
                        val isMine = m.senderId == state.settings.userId
                        AsakaGlassCard(
                            cornerRadius = 14.dp,
                            borderColor = if (m.isPinned) palette.goldAccent else null
                        ) {
                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                                        Text(m.senderName, style = MaterialTheme.typography.labelLarge, color = palette.goldAccent, fontWeight = FontWeight.Bold)
                                        if (m.senderRole.isNotBlank()) {
                                            Spacer(modifier = Modifier.width(6.dp))
                                            Text(m.senderRole.uppercase(), style = MaterialTheme.typography.labelSmall, color = palette.emeraldAccent)
                                        }
                                    }
                                    Row {
                                        IconButton(onClick = { replyTarget = m; editingMsg = null }, modifier = Modifier.size(28.dp)) {
                                            Icon(Icons.Rounded.Reply, contentDescription = "Reply", tint = palette.textMuted, modifier = Modifier.size(16.dp))
                                        }
                                        if (isMine && !m.isDeleted) {
                                            IconButton(onClick = { editingMsg = m; msgDraft = m.text; replyTarget = null }, modifier = Modifier.size(28.dp)) {
                                                Icon(Icons.Rounded.Edit, contentDescription = "Edit", tint = palette.textMuted, modifier = Modifier.size(16.dp))
                                            }
                                            IconButton(onClick = { vm.deleteCommunityMessageV8(m.id) }, modifier = Modifier.size(28.dp)) {
                                                Icon(Icons.Rounded.Delete, contentDescription = "Delete", tint = palette.danger, modifier = Modifier.size(16.dp))
                                            }
                                        } else {
                                            IconButton(onClick = { vm.reportCommunityContentV8("message", m.id, "Nojoʻya xabar") }, modifier = Modifier.size(28.dp)) {
                                                Icon(Icons.Rounded.Flag, contentDescription = "Report", tint = palette.textMuted, modifier = Modifier.size(16.dp))
                                            }
                                        }
                                    }
                                }
                                if (!m.replyToPreview.isNullOrBlank()) {
                                    Text("↳ ${m.replyToPreview}", style = MaterialTheme.typography.labelSmall, color = palette.textMuted, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                }
                                Text(m.text, style = MaterialTheme.typography.bodyMedium, color = palette.textPrimary)
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                    listOf("👍", "❤️", "🤲").forEach { emoji ->
                                        val existing = m.reactions.firstOrNull { it.emoji == emoji }
                                        Surface(
                                            shape = RoundedCornerShape(8.dp),
                                            color = if (existing?.reactedByMe == true) palette.goldSoftBg else palette.glassSurface,
                                            modifier = Modifier.clickable { vm.toggleCommunityReactionV8(m.id, emoji) }
                                        ) {
                                            Text(
                                                text = if (existing != null) "$emoji ${existing.count}" else emoji,
                                                style = MaterialTheme.typography.labelSmall,
                                                color = palette.textPrimary,
                                                modifier = Modifier.padding(horizontal = 7.dp, vertical = 3.dp)
                                            )
                                        }
                                    }
                                    if (!m.editedAt.isNullOrBlank()) {
                                        Text("(${strings.pick("tahrirlangan", "таҳрирланган", "ред.", "edited")})", style = MaterialTheme.typography.labelSmall, color = palette.textMuted)
                                    }
                                }
                            }
                        }
                    }
                }

                // Composer bar with Reply/Edit preview
                if (replyTarget != null || editingMsg != null) {
                    Row(
                        modifier = Modifier.fillMaxWidth().background(palette.glassSurfaceElevated).padding(horizontal = 14.dp, vertical = 6.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = if (editingMsg != null) "${strings.pick("Tahrirlash", "Таҳрирлаш", "Редактирование", "Editing")}: ${editingMsg?.text?.take(40)}"
                            else "${strings.pick("Javob", "Жавоб", "Ответ", "Reply")}: ${replyTarget?.senderName}",
                            style = MaterialTheme.typography.labelMedium,
                            color = palette.goldAccent,
                            modifier = Modifier.weight(1f)
                        )
                        IconButton(onClick = { replyTarget = null; editingMsg = null; msgDraft = "" }, modifier = Modifier.size(24.dp)) {
                            Icon(Icons.Rounded.Close, contentDescription = "Close", tint = palette.textMuted, modifier = Modifier.size(16.dp))
                        }
                    }
                }
                Row(
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    OutlinedTextField(
                        value = msgDraft,
                        onValueChange = { msgDraft = it },
                        placeholder = { Text(strings.pick("Xabar yozing...", "Хабар ёзинг...", "Напишите сообщение...", "Write a message...")) },
                        modifier = Modifier.weight(1f),
                        maxLines = 3
                    )
                    Spacer(modifier = Modifier.width(6.dp))
                    IconButton(onClick = {
                        val clean = msgDraft.trim()
                        if (clean.isNotBlank()) {
                            if (editingMsg != null) {
                                vm.editCommunityMessageV8(editingMsg!!.id, clean)
                                editingMsg = null
                            } else {
                                vm.sendCommunityMessageV8(state.activeGroupId, clean, replyTarget?.id)
                                replyTarget = null
                            }
                            msgDraft = ""
                        }
                    }) {
                        Icon(Icons.AutoMirrored.Rounded.Send, contentDescription = "Send", tint = palette.goldAccent)
                    }
                }
            }

            "directory" -> {
                LazyColumn(
                    contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 110.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                            OutlinedTextField(
                                value = userSearch,
                                onValueChange = { userSearch = it },
                                placeholder = { Text(strings.pick("Foydalanuvchi izlash...", "Фойдаланувчи излаш...", "Поиск участника...", "Search member...")) },
                                singleLine = true,
                                modifier = Modifier.weight(1f)
                            )
                            Button(onClick = { vm.searchCommunityDirectory(userSearch) }) {
                                Text(strings.pick("Izlash", "Излаш", "Поиск", "Search"))
                            }
                        }
                    }
                    items(state.communityDirectory, key = { it.userId }) { u ->
                        AsakaGlassCard(cornerRadius = 16.dp) {
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(u.displayName, style = MaterialTheme.typography.titleSmall, color = palette.goldAccent)
                                        Text("${u.rankTitle.ifBlank { "Aʼzo" }} · ${u.score} XP · ${u.messagesCount} xabar", style = MaterialTheme.typography.labelMedium, color = palette.textSecondary)
                                    }
                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        OutlinedButton(onClick = {
                                            vm.openCommunityDm(u.userId)
                                            activeTab = "chat"
                                        }) {
                                            Text("DM", color = palette.emeraldAccent)
                                        }
                                        IconButton(onClick = { vm.toggleFollowOrBlockCommunityUser(u.userId, "follow") }) {
                                            Icon(Icons.Rounded.PersonAdd, contentDescription = "Follow", tint = if (u.isFollowing) palette.goldAccent else palette.textMuted)
                                        }
                                        IconButton(onClick = { vm.toggleFollowOrBlockCommunityUser(u.userId, "block") }) {
                                            Icon(Icons.Rounded.Block, contentDescription = "Block", tint = if (u.isBlocked) palette.danger else palette.textMuted)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            "leaderboard" -> {
                LazyColumn(
                    contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 110.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf(
                                "daily" to strings.pick("Kunlik", "Кунлик", "День", "Daily"),
                                "weekly" to strings.pick("Haftalik", "Ҳафталик", "Неделя", "Weekly"),
                                "all_time" to strings.pick("Umumiy", "Умумий", "Всего", "All Time")
                            ).forEach { (period, label) ->
                                val active = leaderboardPeriod == period
                                Surface(
                                    shape = RoundedCornerShape(10.dp),
                                    color = if (active) palette.goldSoftBg else palette.glassSurface,
                                    border = BorderStroke(1.dp, if (active) palette.goldAccent else palette.luminousBorder),
                                    modifier = Modifier.clickable {
                                        leaderboardPeriod = period
                                        vm.loadCommunityLeaderboard(period)
                                    }
                                ) {
                                    Text(label, color = if (active) palette.goldAccent else palette.textSecondary, style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp))
                                }
                            }
                        }
                    }
                    items(state.communityLeaderboard, key = { it.userId + it.rank }) { item ->
                        AsakaGlassCard(cornerRadius = 14.dp, borderColor = if (item.rank <= 3) palette.goldAccent else null) {
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text("#${item.rank}", style = MaterialTheme.typography.titleMedium, color = palette.goldAccent, fontWeight = FontWeight.Bold)
                                    Spacer(modifier = Modifier.width(12.dp))
                                    Column {
                                        Text(item.displayName, style = MaterialTheme.typography.titleSmall, color = palette.textPrimary)
                                        Text(item.badgeTitle.ifBlank { "${item.messagesCount} xabar" }, style = MaterialTheme.typography.labelMedium, color = palette.textSecondary)
                                    }
                                }
                                Text("${item.score} XP", style = MaterialTheme.typography.titleSmall, color = palette.emeraldAccent, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }

            else -> {
                LazyColumn(
                    contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 110.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    items(state.communityEventsV8, key = { it.id }) { ev ->
                        AsakaGlassCard(cornerRadius = 16.dp) {
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text(ev.title, style = MaterialTheme.typography.titleSmall, color = palette.goldAccent)
                                Text(ev.description, style = MaterialTheme.typography.bodySmall, color = palette.textPrimary)
                                Text("${ev.startsAt} · ${ev.location} · ${ev.rsvpCount} RSVP", style = MaterialTheme.typography.labelMedium, color = palette.emeraldAccent)
                                OutlinedButton(onClick = { vm.rsvpCommunityEventV8(ev.id) }) {
                                    Icon(Icons.Rounded.CheckCircle, contentDescription = null, tint = palette.goldAccent, modifier = Modifier.size(16.dp))
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Text(
                                        if (ev.myRsvp == "going") strings.pick("Ishtirok tasdiqlangan", "Иштирок тасдиқланган", "Вы идёте", "Going")
                                        else strings.pick("Ishtirok etaman (RSVP)", "Иштирок этаман", "Участвовать", "RSVP"),
                                        color = palette.goldAccent
                                    )
                                }
                            }
                        }
                    }
                    items(state.centralDb.charityCampaigns, key = { it.id }) { ch ->
                        AsakaGlassCard(cornerRadius = 16.dp, borderColor = palette.emeraldAccent.copy(alpha = 0.5f)) {
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text(ch.title, style = MaterialTheme.typography.titleSmall, color = palette.emeraldAccent)
                                Text(ch.description, style = MaterialTheme.typography.bodySmall, color = palette.textSecondary)
                                if (ch.goalAmountUzs > 0) {
                                    Text("${ch.collectedAmountUzs} / ${ch.goalAmountUzs} soʻm", style = MaterialTheme.typography.labelMedium, color = palette.goldAccent)
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    val story = activeStory
    if (story != null) {
        AlertDialog(
            onDismissRequest = { activeStory = null },
            title = { Text("${story.authorName} · ${story.title}") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(story.caption.ifBlank { story.title }, style = MaterialTheme.typography.bodyMedium)
                    Text("👁 ${story.viewsCount} · ❤️ ${story.likesCount}", style = MaterialTheme.typography.labelMedium, color = palette.goldAccent)
                }
            },
            confirmButton = {
                Button(onClick = { vm.reactToStoryV8(story.id, "❤️"); activeStory = null }) {
                    Text("❤️ ${strings.pick("Yoqdi", "Ёқди", "Нравится", "Like")}")
                }
            },
            dismissButton = {
                TextButton(onClick = { activeStory = null }) {
                    Text(strings.pick("Yopish", "Ёпиш", "Закрыть", "Close"))
                }
            }
        )
    }
}

// =========================================================================
// 3. EDITORIAL MEDIA PORTAL v8 (Lenta, Social Posts, Reels, Galleries, Audio)
// =========================================================================
@Composable
fun EditorialPortalV8Screen(
    initialTab: String = "lenta",
    state: AsakaUiState,
    vm: AsakaAppViewModel,
    onBack: () -> Unit
) {
    val palette = LocalAsakaColors.current
    val strings = LocalAsakaStrings.current
    val context = LocalContext.current
    var selectedTab by remember(initialTab) { mutableStateOf(initialTab) }

    LaunchedEffect(Unit) {
        if (state.editorialLenta.isEmpty()) vm.loadEditorialV8()
    }

    Column(modifier = Modifier.fillMaxSize()) {
        V8TopBar(
            title = strings.pick("Media Portal & Lenta v8", "Медиа Портал & Лента v8", "Медиа Портал и Лента v8", "Editorial Media Portal v8"),
            subtitle = strings.pick("Maqolalar · Media Postlar · Reels · Galereya · Podcast", "Мақолалар · Постлар · Reels · Галерея · Аудио", "Статьи · Посты · Reels · Галереи · Подкасты", "Feed · Social Posts · Reels · Galleries · Audio"),
            onBack = onBack,
            onRefresh = { vm.loadEditorialV8() }
        )

        LazyRow(
            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            val tabs = listOf(
                Triple("lenta", Icons.Rounded.DynamicFeed, strings.pick("Lenta", "Лента", "Лента", "Feed")),
                Triple("posts", Icons.Rounded.Share, strings.pick("Postlar", "Постлар", "Посты", "Posts")),
                Triple("reels", Icons.Rounded.VideoLibrary, "Reels"),
                Triple("galleries", Icons.Rounded.PhotoLibrary, strings.pick("Galereya", "Галерея", "Галереи", "Galleries")),
                Triple("audio", Icons.Rounded.Audiotrack, strings.pick("Podkast", "Подкаст", "Подкасты", "Podcasts"))
            )
            items(tabs) { (id, icon, lbl) ->
                val active = selectedTab == id
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = if (active) palette.goldSoftBg else palette.glassSurface,
                    border = BorderStroke(1.dp, if (active) palette.goldAccent else palette.luminousBorder),
                    modifier = Modifier.clickable { selectedTab = id }
                ) {
                    Row(modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Icon(icon, contentDescription = null, tint = if (active) palette.goldAccent else palette.textSecondary, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(lbl, color = if (active) palette.goldAccent else palette.textSecondary, style = MaterialTheme.typography.labelMedium)
                    }
                }
            }
        }

        LazyColumn(
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 110.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            when (selectedTab) {
                "posts" -> {
                    items(state.editorialSocialPosts, key = { it.id }) { p ->
                        AsakaGlassCard(cornerRadius = 16.dp) {
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text("${p.platform.uppercase()} · ${p.contentType}", style = MaterialTheme.typography.labelMedium, color = palette.goldAccent)
                                Text(p.title.ifBlank { p.caption.take(60) }, style = MaterialTheme.typography.titleSmall, color = palette.textPrimary)
                                if (p.caption.isNotBlank()) Text(p.caption, style = MaterialTheme.typography.bodySmall, color = palette.textSecondary, maxLines = 3, overflow = TextOverflow.Ellipsis)
                                if (p.externalUrl.isNotBlank()) {
                                    OutlinedButton(onClick = {
                                        try {
                                            context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(p.externalUrl)))
                                        } catch (_: Exception) {}
                                    }) {
                                        Icon(Icons.Rounded.OpenInNew, contentDescription = null, modifier = Modifier.size(16.dp))
                                        Spacer(modifier = Modifier.width(6.dp))
                                        Text(strings.pick("Ochish", "Очиш", "Открыть", "Open"))
                                    }
                                }
                            }
                        }
                    }
                }
                "reels" -> {
                    items(state.editorialReels, key = { it.id }) { r ->
                        AsakaGlassCard(cornerRadius = 16.dp) {
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text(r.title, style = MaterialTheme.typography.titleSmall, color = palette.goldAccent)
                                if (r.description.isNotBlank()) Text(r.description, style = MaterialTheme.typography.bodySmall, color = palette.textSecondary)
                                Text("👁 ${r.viewsCount} · ❤️ ${r.likesCount}", style = MaterialTheme.typography.labelMedium, color = palette.emeraldAccent)
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    if (r.videoUrl.isNotBlank()) {
                                        Button(onClick = {
                                            vm.recordEditorialEngage("reel", "play", r.slug)
                                            try {
                                                context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(r.videoUrl)))
                                            } catch (_: Exception) {}
                                        }) {
                                            Icon(Icons.Rounded.PlayArrow, contentDescription = null)
                                            Spacer(modifier = Modifier.width(4.dp))
                                            Text(strings.pick("Koʻrish", "Кўриш", "Смотреть", "Watch"))
                                        }
                                    }
                                    IconButton(onClick = { vm.recordEditorialEngage("reel", "like", r.slug) }) {
                                        Icon(Icons.Rounded.FavoriteBorder, contentDescription = "Like", tint = palette.goldAccent)
                                    }
                                }
                            }
                        }
                    }
                }
                "galleries" -> {
                    items(state.editorialGalleries, key = { it.id }) { g ->
                        AsakaGlassCard(cornerRadius = 16.dp) {
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text(g.title, style = MaterialTheme.typography.titleSmall, color = palette.goldAccent)
                                if (g.description.isNotBlank()) Text(g.description, style = MaterialTheme.typography.bodySmall, color = palette.textSecondary)
                                Text("${g.imageUrls.size} ${strings.pick("ta rasm", "та расм", "фото", "photos")}", style = MaterialTheme.typography.labelMedium, color = palette.emeraldAccent)
                            }
                        }
                    }
                }
                "audio" -> {
                    items(state.editorialAudio, key = { it.id }) { a ->
                        AsakaGlassCard(cornerRadius = 16.dp) {
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(a.title, style = MaterialTheme.typography.titleSmall, color = palette.goldAccent)
                                    Text("${a.speaker} · ${a.categoryName}", style = MaterialTheme.typography.labelMedium, color = palette.textSecondary)
                                }
                                IconButton(onClick = {
                                    vm.recordEditorialEngage("audio", "play", a.slug)
                                    vm.playExternalAudio("editorial_${a.id}", a.audioUrl, a.title, a.speaker)
                                }) {
                                    Icon(Icons.Rounded.PlayArrow, contentDescription = "Play", tint = palette.goldAccent)
                                }
                            }
                        }
                    }
                }
                else -> {
                    items(state.editorialLenta, key = { it.id }) { item ->
                        AsakaGlassCard(cornerRadius = 16.dp) {
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text("${item.kind.uppercase()} · ${item.categoryName}", style = MaterialTheme.typography.labelMedium, color = palette.emeraldAccent)
                                    Text("👁 ${item.viewsCount}", style = MaterialTheme.typography.labelSmall, color = palette.textMuted)
                                }
                                Text(item.title, style = MaterialTheme.typography.titleSmall, color = palette.goldAccent)
                                if (item.summary.isNotBlank()) Text(item.summary, style = MaterialTheme.typography.bodySmall, color = palette.textPrimary)
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    IconButton(onClick = { vm.recordEditorialEngage(item.kind, "like", item.slug.ifBlank { item.id }) }) {
                                        Icon(Icons.Rounded.Favorite, contentDescription = "Like", tint = palette.goldAccent, modifier = Modifier.size(18.dp))
                                    }
                                    IconButton(onClick = {
                                        AsakaShareUtils.shareText(context, item.title, "${item.title}\n\n${item.summary}", "editorial")
                                    }) {
                                        Icon(Icons.Rounded.Share, contentDescription = "Share", tint = palette.emeraldAccent, modifier = Modifier.size(18.dp))
                                    }
                                    if (item.kind == "audio" && item.mediaUrl.isNotBlank()) {
                                        OutlinedButton(onClick = {
                                            vm.playExternalAudio("lenta_${item.id}", item.mediaUrl, item.title, "ASAKA ZIYO")
                                        }) {
                                            Icon(Icons.Rounded.PlayArrow, contentDescription = null, modifier = Modifier.size(16.dp))
                                            Spacer(modifier = Modifier.width(4.dp))
                                            Text(strings.pick("Tinglash", "Тинглаш", "Слушать", "Listen"))
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
