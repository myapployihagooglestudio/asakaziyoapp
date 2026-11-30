package uz.asakaziyo.app.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.QueueMusic
import androidx.compose.material.icons.rounded.CloudDone
import androidx.compose.material.icons.rounded.CloudDownload
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import uz.asakaziyo.app.data.QariProfile
import uz.asakaziyo.app.data.QariSurahTrack
import uz.asakaziyo.app.i18n.LocalAsakaStrings
import uz.asakaziyo.app.ui.theme.AsakaGlassCard
import uz.asakaziyo.app.ui.theme.AsakaShimmerBox
import uz.asakaziyo.app.ui.theme.LocalAsakaColors
import uz.asakaziyo.app.viewmodel.AsakaUiState

@Composable
fun AudioScreen(
    state: AsakaUiState,
    onSelectQari: (QariProfile) -> Unit,
    onPlayTrack: (QariSurahTrack) -> Unit,
    onTogglePlay: () -> Unit,
    onDownloadTrack: (QariSurahTrack) -> Unit,
    onOpenFullPlayer: () -> Unit
) {
    val palette = LocalAsakaColors.current
    val strings = LocalAsakaStrings.current
    var subTab by remember { mutableIntStateOf(0) } // 0=Qorilar & 114 Sura, 1=Pleylistlar
    var surahSearch by remember { mutableStateOf("") }

    val filteredTracks = remember(surahSearch, state.qariTracks) {
        val q = surahSearch.trim().lowercase()
        if (q.isBlank()) state.qariTracks
        else state.qariTracks.filter {
            it.surahNameUz.lowercase().contains(q) || it.surahNumber.toString() == q
        }
    }

    Column(modifier = Modifier.fillMaxSize().padding(horizontal = 16.dp, vertical = 12.dp)) {
        Text(
            strings.pick("Qurʼon Audio & Qorilar", "Қуръон Аудио & Қорилар", "Аудио Коран и Чтецы", "Qur'an Audio & Qaris"),
            style = MaterialTheme.typography.headlineSmall,
            color = palette.textPrimary
        )
        Text(
            strings.pick(
                "Media3 fon pleeri · Lock Screen & Bluetooth boshqaruvi",
                "Media3 фон плеери · Lock Screen ва Bluetooth бошқаруви",
                "Фоновый плеер Media3 · Экран блокировки и Bluetooth",
                "Media3 Background Player · Lock Screen & Bluetooth Controls"
            ),
            style = MaterialTheme.typography.bodySmall,
            color = palette.textSecondary
        )
        Spacer(modifier = Modifier.height(10.dp))

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            listOf(
                strings.pick("Qorilar (114 Sura)", "Қорилар (114 Сура)", "Чтецы (114 сур)", "Qaris (114 Surahs)"),
                "${strings.playlists} (${state.playlists.size})"
            ).forEachIndexed { idx, lbl ->
                val active = subTab == idx
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = if (active) palette.goldSoftBg else palette.glassSurface,
                    border = BorderStroke(1.dp, if (active) palette.goldAccent else palette.luminousBorder),
                    modifier = Modifier.weight(1f).clickable { subTab = idx }
                ) {
                    Text(lbl, color = if (active) palette.goldAccent else palette.textSecondary, style = MaterialTheme.typography.labelMedium, textAlign = TextAlign.Center, modifier = Modifier.padding(vertical = 9.dp))
                }
            }
        }
        Spacer(modifier = Modifier.height(10.dp))

        if (subTab == 0) {
            if (state.isLoadingQaris && state.qaris.isEmpty()) {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    repeat(4) { AsakaShimmerBox(modifier = Modifier.fillMaxWidth().height(64.dp)) }
                }
            } else {
                // Horizontal Qari Selector
                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(state.qaris, key = { it.id }) { qari ->
                        val selected = state.selectedQari?.id == qari.id
                        Surface(
                            shape = RoundedCornerShape(16.dp),
                            color = if (selected) palette.goldSoftBg else palette.glassSurface,
                            border = BorderStroke(1.dp, if (selected) palette.goldAccent else palette.luminousBorder),
                            modifier = Modifier.clickable { onSelectQari(qari) }
                        ) {
                            Column(modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp)) {
                                Text(qari.nameUz, style = MaterialTheme.typography.titleSmall, color = if (selected) palette.goldAccent else palette.textPrimary, fontWeight = FontWeight.Bold)
                                val readyText = when {
                                    qari.isCompleteReady -> strings.pick("114/114 sura tayyor", "114/114 сура тайёр", "114/114 сур готово", "114/114 surahs ready")
                                    qari.publishedSurahsCount > 0 -> "${qari.publishedSurahsCount}/114"
                                    !qari.externalSurahBaseUrl.isNullOrBlank() -> "CDN (${qari.publishedSurahsCount}/114)"
                                    else -> strings.pick("0/114 (yuklanmoqda)", "0/114 (юкланмоқда)", "0/114 (ожидание)", "0/114 (pending)")
                                }
                                Text("${qari.countryUz} · $readyText", style = MaterialTheme.typography.labelMedium, color = palette.textSecondary)
                            }
                        }
                    }
                }
                Spacer(modifier = Modifier.height(10.dp))

                OutlinedTextField(
                    value = surahSearch,
                    onValueChange = { surahSearch = it },
                    leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null, tint = palette.goldAccent) },
                    placeholder = {
                        Text(
                            strings.pick(
                                "114 suradan izlash (masalan: Yosin yoki 36)...",
                                "114 сурадан излаш (масалан: Ёсин ёки 36)...",
                                "Поиск среди 114 сур (напр., Ясин или 36)...",
                                "Search 114 surahs (e.g., Yasin or 36)..."
                            )
                        )
                    },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(modifier = Modifier.height(10.dp))

                LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp), contentPadding = PaddingValues(bottom = 120.dp)) {
                    items(filteredTracks, key = { it.trackKey }) { track ->
                        val isCurrent = state.playback.trackKey == track.trackKey
                        val dlTask = state.downloadTasks[track.trackKey]
                        AsakaGlassCard(
                            cornerRadius = 16.dp,
                            borderColor = if (isCurrent) palette.goldAccent else null,
                            onClick = {
                                if (track.isAvailable && track.streamUrl.isNotBlank()) {
                                    if (isCurrent) onOpenFullPlayer() else onPlayTrack(track)
                                }
                            }
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                                    Surface(shape = RoundedCornerShape(10.dp), color = palette.goldSoftBg) {
                                        Text("${track.surahNumber}", color = palette.goldAccent, style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(horizontal = 9.dp, vertical = 6.dp))
                                    }
                                    Spacer(modifier = Modifier.width(10.dp))
                                    Column {
                                        Text(track.surahNameUz, style = MaterialTheme.typography.titleSmall, color = palette.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        val subLabel = when {
                                            !track.isAvailable || track.streamUrl.isBlank() -> "${strings.pick("Hali yuklanmagan", "Ҳали юкланмаган", "Ещё не загружено", "Not uploaded yet")} · ${track.qariName}"
                                            dlTask?.status == "DOWNLOADING" -> "${strings.pick("Yuklanmoqda", "Юкланмоқда", "Загрузка", "Downloading")}: ${dlTask.progressPercent}%"
                                            track.isDownloadedOffline -> "${strings.downloadedBadge} · ${track.qariName}"
                                            track.isServerHosted -> "Server MP3 (v${track.version}) · ${track.qariName}"
                                            else -> track.qariName
                                        }
                                        Text(subLabel, style = MaterialTheme.typography.labelMedium, color = if (track.isDownloadedOffline) palette.emeraldAccent else palette.textSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    }
                                }
                                if (track.isAvailable && track.streamUrl.isNotBlank()) {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        IconButton(onClick = { onDownloadTrack(track) }) {
                                            Icon(
                                                imageVector = if (track.isDownloadedOffline) Icons.Rounded.CloudDone else Icons.Rounded.CloudDownload,
                                                contentDescription = "Download",
                                                tint = if (track.isDownloadedOffline) palette.emeraldAccent else palette.textMuted,
                                                modifier = Modifier.size(19.dp)
                                            )
                                        }
                                        IconButton(onClick = { if (isCurrent) onTogglePlay() else onPlayTrack(track) }) {
                                            Icon(
                                                imageVector = if (isCurrent && state.playback.isPlaying) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                                                contentDescription = "Play",
                                                tint = palette.goldAccent
                                            )
                                        }
                                    }
                                } else {
                                    Text(
                                        strings.pick("Kutilmoqda", "Кутилмоқда", "Ожидание", "Pending"),
                                        style = MaterialTheme.typography.labelMedium,
                                        color = palette.textMuted
                                    )
                                }
                            }
                        }
                    }
                }
            }
        } else {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp), contentPadding = PaddingValues(bottom = 120.dp)) {
                items(state.playlists, key = { it.id }) { pl ->
                    AsakaGlassCard(cornerRadius = 16.dp, onClick = {
                        val targetTrack = state.qariTracks.firstOrNull { it.surahNumber == pl.firstSurahNumber }
                            ?: state.qariTracks.firstOrNull()
                        if (targetTrack != null) onPlayTrack(targetTrack)
                    }) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.AutoMirrored.Rounded.QueueMusic, contentDescription = null, tint = palette.goldAccent, modifier = Modifier.size(26.dp))
                            Spacer(modifier = Modifier.width(12.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(pl.titleUz, style = MaterialTheme.typography.titleSmall, color = palette.textPrimary)
                                Text(pl.descriptionUz.ifBlank { "${pl.trackCount} ta sura" }, style = MaterialTheme.typography.bodySmall, color = palette.textSecondary)
                            }
                            Text(
                                if (pl.isOfficial) strings.pick("RASMIY", "РАСМИЙ", "ОФИЦ.", "OFFICIAL")
                                else strings.pick("SHAXSIY", "ШАХСИЙ", "ЛИЧНЫЙ", "PERSONAL"),
                                style = MaterialTheme.typography.labelMedium,
                                color = palette.emeraldAccent
                            )
                        }
                    }
                }
            }
        }
    }
}
