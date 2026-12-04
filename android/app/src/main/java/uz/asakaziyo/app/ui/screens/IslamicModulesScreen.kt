package uz.asakaziyo.app.ui.screens

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.location.LocationManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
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
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.GpsFixed
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material.icons.rounded.Sync
import androidx.compose.material.icons.rounded.Warning
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import uz.asakaziyo.app.data.AiRoutingMode
import uz.asakaziyo.app.data.AsakaCatalogData
import uz.asakaziyo.app.data.CityOption
import uz.asakaziyo.app.data.DownloadTaskState
import uz.asakaziyo.app.i18n.LocalAsakaStrings
import uz.asakaziyo.app.ui.theme.AsakaGlassCard
import uz.asakaziyo.app.ui.theme.AsakaProgressRing
import uz.asakaziyo.app.ui.theme.LocalAsakaColors
import uz.asakaziyo.app.viewmodel.AsakaAppViewModel
import uz.asakaziyo.app.viewmodel.AsakaUiState
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.sin

@Composable
fun IslamicModuleRouterScreen(
    moduleId: String,
    state: AsakaUiState,
    vm: AsakaAppViewModel,
    onBack: () -> Unit,
    onOpenModule: (String) -> Unit,
    onSelectCity: (CityOption) -> Unit,
    onTasbehTap: () -> Unit,
    onTasbehReset: () -> Unit,
    onTasbehPreset: (Int) -> Unit,
    onSendAi: (String) -> Unit,
    onRequestVoiceInput: () -> Unit,
    onCancelDownload: (String) -> Unit,
    onRetryDownload: (DownloadTaskState) -> Unit,
    onDeleteDownloaded: (String) -> Unit,
    onClearAllDownloads: () -> Unit,
    onSyncNow: () -> Unit
) {
    when (moduleId) {
        "prayer" -> PrayerTimesModuleScreen(state, vm, onBack, onSelectCity)
        "qibla" -> QiblaCompassModuleScreen(state, onBack)
        "tasbeh" -> TasbehModuleScreen(state, onBack, onTasbehTap, onTasbehReset, onTasbehPreset)
        "hadith" -> HadithDuaModuleScreen(state, onBack)
        "offline" -> OfflineCenterModuleScreen(
            state,
            onBack,
            onCancelDownload,
            onRetryDownload,
            onDeleteDownloaded,
            onClearAllDownloads,
            onSyncNow
        )
        "ai" -> AiAssistantModuleScreen(state, vm, onBack, onSendAi, onRequestVoiceInput, onOpenModule)
        "auth" -> UnifiedAuthFullScreen(state = state, vm = vm, onBack = onBack)
        "editorial", "lenta", "reels", "galleries", "posts" -> EditorialPortalV8Screen(
            initialTab = if (moduleId == "editorial") "lenta" else moduleId,
            state = state,
            vm = vm,
            onBack = onBack
        )
        "all_services" -> AllServicesHubScreen(
            state = state,
            onBack = onBack,
            onOpenModule = onOpenModule,
            onRefresh = { vm.checkManifestAndRefresh(force = true) }
        )
        "articles", "news", "announcements" -> ArticlesNewsScreen(
            initialTab = moduleId,
            state = state,
            vm = vm,
            onBack = onBack
        )
        "community", "charity", "leaderboard" -> CommunityV8Screen(
            initialTab = if (moduleId == "charity") "charity" else if (moduleId == "leaderboard") "leaderboard" else "chat",
            state = state,
            vm = vm,
            onBack = onBack
        )
        "quiz", "khatm" -> QuizAndKhatmScreen(
            initialTab = moduleId,
            state = state,
            vm = vm,
            onBack = onBack
        )
        "library", "academy", "media", "tv" -> LibraryMediaScreen(
            initialTab = moduleId,
            state = state,
            vm = vm,
            onBack = onBack
        )
        "scholars", "mosques", "calendar", "fasting", "notifications", "favorites", "legal" -> KnowledgeAndToolsScreen(
            moduleId = moduleId,
            state = state,
            vm = vm,
            onBack = onBack
        )
        "planner" -> SmartIbadatPlannerScreen(state = state, vm = vm, onBack = onBack)
        "performance" -> AppPerformanceCenterScreen(state = state, vm = vm, onBack = onBack)
        "daily_archive" -> DailyWisdomArchiveScreen(state = state, vm = vm, onBack = onBack)
        "achievements" -> IslamicAchievementsScreen(state = state, onBack = onBack)
        "prayer_journal" -> PrayerJournalScreen(state = state, vm = vm, onBack = onBack)
        "reminder_dashboard" -> ReminderDashboardScreen(
            state = state,
            vm = vm,
            onBack = onBack,
            onOpenPlanner = { onOpenModule("planner") }
        )
        "display" -> PublicDisplayScreen(state = state, onBack = onBack)
        "admin" -> AdminPanelScreen(state = state, vm = vm, onBack = onBack)
        else -> AllServicesHubScreen(
            state = state,
            onBack = onBack,
            onOpenModule = onOpenModule,
            onRefresh = { vm.checkManifestAndRefresh(force = true) }
        )
    }
}

@Composable
private fun ModuleTopBar(title: String, subtitle: String, onBack: () -> Unit) {
    val palette = LocalAsakaColors.current
    Row(
        modifier = Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        IconButton(onClick = onBack) {
            Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back", tint = palette.goldAccent)
        }
        Column {
            Text(title, style = MaterialTheme.typography.titleMedium, color = palette.textPrimary)
            Text(subtitle, style = MaterialTheme.typography.labelMedium, color = palette.textSecondary)
        }
    }
}

@SuppressLint("MissingPermission")
private fun readLastKnownLocationAndResolve(
    context: Context,
    vm: AsakaAppViewModel,
    onNoFix: () -> Unit
) {
    try {
        val hasFine = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val hasCoarse = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        if (!hasFine && !hasCoarse) {
            onNoFix()
            return
        }
        val lm = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
        val loc = lm?.getLastKnownLocation(LocationManager.GPS_PROVIDER)
            ?: lm?.getLastKnownLocation(LocationManager.NETWORK_PROVIDER)
            ?: lm?.getLastKnownLocation(LocationManager.PASSIVE_PROVIDER)
        if (loc != null) {
            vm.resolveGpsCity(loc.latitude, loc.longitude)
        } else {
            onNoFix()
        }
    } catch (_: Exception) {
        onNoFix()
    }
}

@Composable
private fun PrayerTimesModuleScreen(
    state: AsakaUiState,
    vm: AsakaAppViewModel,
    onBack: () -> Unit,
    onSelectCity: (CityOption) -> Unit
) {
    val palette = LocalAsakaColors.current
    val strings = LocalAsakaStrings.current
    val context = LocalContext.current
    var cityQuery by remember { mutableStateOf("") }
    var gpsNotice by remember { mutableStateOf("") }
    val prayer = state.prayerSchedule
    val weather = state.weather

    val locationLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { perms ->
        val granted = perms[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            perms[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        if (granted) {
            readLastKnownLocationAndResolve(context, vm) {
                gpsNotice = strings.pick(
                    "GPS koordinatasi topilmadi. Shaharni qoʻlda tanlang.",
                    "GPS координатаси топилмади.",
                    "Координаты GPS не найдены. Выберите город вручную.",
                    "GPS location unavailable. Select city manually."
                )
            }
        } else {
            gpsNotice = strings.pick(
                "Joylashuv ruxsati berilmadi.",
                "Жойлашув рухсати берилмади.",
                "Доступ к геолокации отклонён.",
                "Location permission denied."
            )
        }
    }

    val filteredCities = remember(cityQuery, state.availableCities) {
        val q = cityQuery.trim().lowercase()
        if (q.isBlank()) state.availableCities.take(24)
        else state.availableCities.filter {
            it.cityName.lowercase().contains(q) || it.regionName.lowercase().contains(q) || it.countryName.lowercase().contains(q)
        }.take(30)
    }

    Column(modifier = Modifier.fillMaxSize()) {
        ModuleTopBar(
            strings.pick("Namoz Vaqtlari & Ob-havo", "Намоз Вақтлари & Об-ҳаво", "Время намаза и погода", "Prayer Times & Weather"),
            "Asaka MANUAL_ADMIN · 14 · Global AUTO",
            onBack
        )
        LazyColumn(
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 100.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            item {
                AsakaGlassCard(elevated = true) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Column {
                                Text(prayer?.cityName ?: state.settings.selectedCityName, style = MaterialTheme.typography.headlineSmall, color = palette.goldAccent)
                                Text(
                                    if (prayer?.sourceMode == "MANUAL_ADMIN") {
                                        strings.pick("Admin tomonidan tasdiqlangan (MANUAL_ADMIN)", "Админ томонидан тасдиқланган (MANUAL_ADMIN)", "Утверждено админом (MANUAL_ADMIN)", "Admin Verified (MANUAL_ADMIN)")
                                    } else {
                                        strings.pick("Astronomik AUTO taqvim", "Астрономик AUTO тақвим", "Астрономический AUTO календарь", "Astronomical AUTO schedule")
                                    },
                                    style = MaterialTheme.typography.labelMedium,
                                    color = palette.emeraldAccent
                                )
                            }
                            if (weather != null) {
                                Column(horizontalAlignment = Alignment.End) {
                                    Text("${Math.round(weather.tempC)}°C", style = MaterialTheme.typography.headlineSmall, color = palette.textPrimary)
                                    Text(weather.conditionUz, style = MaterialTheme.typography.labelMedium, color = palette.textSecondary)
                                }
                            }
                        }
                        if (prayer != null) {
                            val rows = listOf(
                                strings.pick("Bomdod (Fajr)", "Бомдод (Фажр)", "Фаджр", "Fajr") to prayer.fajr,
                                strings.pick("Quyosh chiqishi", "Қуёш чиқиши", "Восход", "Sunrise") to prayer.sunrise,
                                strings.pick("Peshin (Dhuhr)", "Пешин (Зуҳр)", "Зухр", "Dhuhr") to prayer.dhuhr,
                                strings.pick("Asr", "Аср", "Аср", "Asr") to prayer.asr,
                                strings.pick("Shom (Maghrib)", "Шом (Мағриб)", "Магриб", "Maghrib") to prayer.maghrib,
                                strings.pick("Xufton (Isha)", "Хуфтон (Иша)", "Иша", "Isha") to prayer.isha
                            ) + if (prayer.tahajjud.isNotBlank()) {
                                listOf(strings.pick("Tahajjud", "Таҳажжуд", "Тахаджуд", "Tahajjud") to prayer.tahajjud)
                            } else emptyList()

                            rows.forEach { (name, time) ->
                                Row(
                                    modifier = Modifier.fillMaxWidth().padding(vertical = 3.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Text(name, style = MaterialTheme.typography.bodyMedium, color = palette.textSecondary)
                                    Text(time, style = MaterialTheme.typography.titleSmall, color = palette.textPrimary, fontWeight = FontWeight.Bold)
                                }
                            }
                            if (weather != null) {
                                Text(weather.attribution, style = MaterialTheme.typography.labelMedium, color = palette.textMuted)
                            }
                        }
                        OutlinedButton(
                            onClick = {
                                gpsNotice = ""
                                val hasFine = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                                val hasCoarse = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
                                if (hasFine || hasCoarse) {
                                    readLastKnownLocationAndResolve(context, vm) {
                                        gpsNotice = strings.pick(
                                            "GPS koordinatasi topilmadi. Shaharni qoʻlda tanlang.",
                                            "GPS координатаси топилмади.",
                                            "Координаты GPS не найдены.",
                                            "GPS location unavailable."
                                        )
                                    }
                                } else {
                                    locationLauncher.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION))
                                }
                            },
                            enabled = !state.isResolvingGps,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Icon(Icons.Rounded.GpsFixed, contentDescription = null, tint = palette.goldAccent, modifier = Modifier.size(18.dp))
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                if (state.isResolvingGps) strings.pick("Aniqlanmoqda...", "Аниқланмоқда...", "Определение...", "Detecting...")
                                else strings.pick("GPS orqali joylashuvni aniqlash", "GPS орқали жойлашувни аниқлаш", "Определить город по GPS", "Detect Nearest City via GPS"),
                                color = palette.goldAccent
                            )
                        }
                        if (gpsNotice.isNotBlank()) {
                            Text(gpsNotice, style = MaterialTheme.typography.labelSmall, color = palette.danger)
                        }
                    }
                }
            }
            item {
                OutlinedTextField(
                    value = cityQuery,
                    onValueChange = { cityQuery = it },
                    placeholder = { Text(strings.pick("Shahar yoki viloyat izlash...", "Шаҳар ёки вилоят излаш...", "Поиск города...", "Search city or region...")) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
            }
            items(filteredCities, key = { it.id }) { city ->
                val selected = city.id == state.settings.selectedCityId
                AsakaGlassCard(
                    cornerRadius = 14.dp,
                    borderColor = if (selected) palette.goldAccent else null,
                    onClick = { onSelectCity(city) }
                ) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column {
                            Text(city.cityName, style = MaterialTheme.typography.titleSmall, color = palette.textPrimary)
                            Text("${city.regionName} · ${city.countryName}", style = MaterialTheme.typography.labelMedium, color = palette.textSecondary)
                        }
                        Text(
                            text = if (city.isManualAdmin) "MANUAL" else "AUTO",
                            color = if (city.isManualAdmin) palette.goldAccent else palette.emeraldAccent,
                            style = MaterialTheme.typography.labelMedium
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun QiblaCompassModuleScreen(state: AsakaUiState, onBack: () -> Unit) {
    val context = LocalContext.current
    val palette = LocalAsakaColors.current
    val strings = LocalAsakaStrings.current
    val haptics = LocalHapticFeedback.current
    var azimuthDeg by remember { mutableFloatStateOf(0f) }

    val selectedCity = state.availableCities.firstOrNull { it.id == state.settings.selectedCityId }
    val lat = selectedCity?.latitude ?: 40.6415
    val lon = selectedCity?.longitude ?: 72.2387
    val qiblaBearing = remember(lat, lon) { calculateQiblaBearing(lat, lon) }
    val delta = ((qiblaBearing - azimuthDeg + 540f) % 360f) - 180f
    val isAligned = abs(delta) <= 4f

    DisposableEffect(context) {
        val sensorManager = context.getSystemService(Context.SENSOR_SERVICE) as SensorManager
        val rotationSensor = sensorManager.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR)
        val listener = object : SensorEventListener {
            override fun onSensorChanged(event: SensorEvent) {
                if (event.sensor.type == Sensor.TYPE_ROTATION_VECTOR) {
                    val rotMatrix = FloatArray(9)
                    val orientation = FloatArray(3)
                    SensorManager.getRotationMatrixFromVector(rotMatrix, event.values)
                    SensorManager.getOrientation(rotMatrix, orientation)
                    val deg = ((Math.toDegrees(orientation[0].toDouble()).toFloat()) + 360f) % 360f
                    azimuthDeg = deg
                }
            }
            override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}
        }
        if (rotationSensor != null) {
            sensorManager.registerListener(listener, rotationSensor, SensorManager.SENSOR_DELAY_UI)
        }
        onDispose { sensorManager.unregisterListener(listener) }
    }

    Column(modifier = Modifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally) {
        ModuleTopBar(strings.qiblaCompass, "${state.settings.selectedCityName} · ${qiblaBearing.toInt()}° WSW", onBack)
        Spacer(modifier = Modifier.height(28.dp))
        Box(modifier = Modifier.size(260.dp), contentAlignment = Alignment.Center) {
            val ringColor = if (isAligned) palette.emeraldAccent else palette.goldAccent
            Canvas(modifier = Modifier.size(250.dp)) {
                drawCircle(color = ringColor.copy(alpha = 0.2f), style = androidx.compose.ui.graphics.drawscope.Stroke(width = 8f))
                rotate(degrees = qiblaBearing - azimuthDeg) {
                    drawLine(
                        color = ringColor,
                        start = Offset(size.width / 2f, size.height / 2f),
                        end = Offset(size.width / 2f, 26f),
                        strokeWidth = 10f
                    )
                    drawCircle(color = ringColor, radius = 14f, center = Offset(size.width / 2f, 26f))
                }
            }
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text("${qiblaBearing.toInt()}°", style = MaterialTheme.typography.displaySmall, color = ringColor)
                Text(
                    if (isAligned) strings.pick("QIBLA TOʻGʻRI!", "ҚИБЛА ТЎҒРИ!", "КИБЛА ТОЧНА!", "QIBLA ALIGNED!")
                    else strings.pick("Telefonni buring", "Телефонни буринг", "Поверните телефон", "Rotate phone"),
                    style = MaterialTheme.typography.labelMedium,
                    color = palette.textSecondary
                )
            }
        }
        Spacer(modifier = Modifier.height(22.dp))
        AsakaGlassCard(modifier = Modifier.padding(horizontal = 20.dp)) {
            Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
                Text(
                    strings.pick("Kaʼba yoʻnalishi (Makka: 21.4225°, 39.8262°)", "Каъба йўналиши (Макка: 21.4225°, 39.8262°)", "Направление на Каабу (Мекка: 21.4225°, 39.8262°)", "Kaaba Direction (Makkah: 21.4225°, 39.8262°)"),
                    style = MaterialTheme.typography.titleSmall,
                    color = palette.goldAccent
                )
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    strings.pick("Aniq ishlashi uchun telefoningizni 8-shaklida aylantirib magnit sensorni kalibrlang.", "Аниқ ишлаши учун телефонингизни 8-шаклида айлантириб магнит сенсорни калибрланг.", "Для точности откалибруйте компас движением «восьмёрка».", "Calibrate compass in a figure-8 motion for accuracy."),
                    style = MaterialTheme.typography.bodySmall,
                    color = palette.textSecondary
                )
                if (isAligned) {
                    haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                }
            }
        }
    }
}

private fun calculateQiblaBearing(latDeg: Double, lonDeg: Double): Float {
    val kaabaLat = Math.toRadians(21.4225)
    val kaabaLon = Math.toRadians(39.8262)
    val lat = Math.toRadians(latDeg)
    val dLon = kaabaLon - Math.toRadians(lonDeg)
    val y = sin(dLon) * cos(kaabaLat)
    val x = cos(lat) * sin(kaabaLat) - sin(lat) * cos(kaabaLat) * cos(dLon)
    return ((Math.toDegrees(atan2(y, x)) + 360.0) % 360.0).toFloat()
}

@Composable
private fun TasbehModuleScreen(
    state: AsakaUiState,
    onBack: () -> Unit,
    onTap: () -> Unit,
    onReset: () -> Unit,
    onPreset: (Int) -> Unit
) {
    val palette = LocalAsakaColors.current
    val strings = LocalAsakaStrings.current
    val haptics = LocalHapticFeedback.current
    val preset = AsakaCatalogData.dhikrPresets[state.tasbehIndex]
    val progress = (state.tasbehCount.toFloat() / preset.third.toFloat()).coerceIn(0f, 1f)

    Column(modifier = Modifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally) {
        ModuleTopBar(
            strings.pick("Raqamli Tasbeh & Zikr", "Рақамли Тасбеҳ & Зикр", "Цифровой тасбих и зикр", "Digital Tasbeh & Dhikr"),
            "${strings.pick("Bugungi jami zikr", "Бугунги жами зикр", "Всего зикров сегодня", "Total dhikr today")}: ${state.tasbehTotalToday}",
            onBack
        )
        LazyRow(
            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            itemsIndexed(AsakaCatalogData.dhikrPresets) { idx, item ->
                val active = idx == state.tasbehIndex
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = if (active) palette.goldSoftBg else palette.glassSurface,
                    border = BorderStroke(1.dp, if (active) palette.goldAccent else palette.luminousBorder),
                    modifier = Modifier.clickable { onPreset(idx) }
                ) {
                    Text(item.first, color = if (active) palette.goldAccent else palette.textSecondary, style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp))
                }
            }
        }
        Spacer(modifier = Modifier.height(20.dp))
        Text(preset.second, fontSize = 30.sp, color = palette.goldAccent, fontWeight = FontWeight.Bold)
        Text(preset.first, style = MaterialTheme.typography.titleMedium, color = palette.textPrimary)
        Spacer(modifier = Modifier.height(26.dp))

        Box(
            modifier = Modifier
                .size(220.dp)
                .clip(CircleShape)
                .background(palette.glassSurfaceElevated)
                .clickable {
                    haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                    onTap()
                },
            contentAlignment = Alignment.Center
        ) {
            AsakaProgressRing(progress = progress, size = 204.dp, strokeWidth = 10.dp) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("${state.tasbehCount}", fontSize = 48.sp, fontWeight = FontWeight.Bold, color = palette.goldAccent)
                    Text("/ ${preset.third}", style = MaterialTheme.typography.titleSmall, color = palette.textSecondary)
                }
            }
        }
        Spacer(modifier = Modifier.height(24.dp))
        OutlinedButton(onClick = onReset) {
            Icon(Icons.Rounded.Refresh, contentDescription = null, tint = palette.goldAccent)
            Spacer(modifier = Modifier.width(6.dp))
            Text(strings.pick("Nolga tushirish", "Нолга тушириш", "Сбросить", "Reset"), color = palette.goldAccent)
        }
    }
}

@Composable
private fun HadithDuaModuleScreen(state: AsakaUiState, onBack: () -> Unit) {
    val context = LocalContext.current
    val palette = LocalAsakaColors.current
    val strings = LocalAsakaStrings.current
    Column(modifier = Modifier.fillMaxSize()) {
        ModuleTopBar(
            strings.pick("Sahih Hadislar va Duolar", "Саҳиҳ Ҳадислар ва Дуолар", "Достоверные хадисы и дуа", "Sahih Hadiths & Duas"),
            strings.pick("Server bilan real-vaqt sinxron + Oflayn toʻplam", "Сервер билан реал-вақт синхрон + Офлайн тўплам", "Синхронизация с сервером + Офлайн сборник", "Real-time Server Sync + Offline Collection"),
            onBack
        )
        LazyColumn(
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 100.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            if (state.centralDb.dynamicHadiths.isNotEmpty()) {
                item { Text("${strings.pick("Admin Hadislari", "Админ Ҳадислари", "Хадисы от админа", "Admin Hadiths")} (${state.centralDb.dynamicHadiths.size})", style = MaterialTheme.typography.titleSmall, color = palette.emeraldAccent) }
                items(state.centralDb.dynamicHadiths, key = { it.id }) { h ->
                    AsakaGlassCard(cornerRadius = 16.dp, borderColor = palette.emeraldAccent.copy(alpha = 0.4f)) {
                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(h.title, style = MaterialTheme.typography.titleSmall, color = palette.goldAccent)
                            if (h.arabic.isNotBlank()) Text(h.arabic, fontSize = 19.sp, color = palette.textPrimary)
                            Text(h.text, style = MaterialTheme.typography.bodyMedium, color = palette.textSecondary)
                            if (h.source.isNotBlank()) Text(h.source, style = MaterialTheme.typography.labelMedium, color = palette.emeraldAccent)
                        }
                    }
                }
            }
            item { Text(strings.pick("Sahih Hadislar", "Саҳиҳ Ҳадислар", "Достоверные хадисы", "Sahih Hadiths"), style = MaterialTheme.typography.titleSmall, color = palette.goldAccent) }
            items(AsakaCatalogData.sahihHadiths) { h ->
                AsakaGlassCard(cornerRadius = 16.dp) {
                    Column {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text(h.titleUz, style = MaterialTheme.typography.titleSmall, color = palette.textPrimary, modifier = Modifier.weight(1f))
                            IconButton(onClick = {
                                val send = Intent(Intent.ACTION_SEND).apply {
                                    type = "text/plain"
                                    putExtra(Intent.EXTRA_TEXT, "${h.titleUz}\n\n${h.textUz}\n(${h.source}) — ASAKA ZIYO")
                                }
                                context.startActivity(Intent.createChooser(send, strings.share))
                            }) { Icon(Icons.Rounded.Share, contentDescription = "Share", tint = palette.goldAccent, modifier = Modifier.size(18.dp)) }
                        }
                        Text(h.textUz, style = MaterialTheme.typography.bodyMedium, color = palette.textSecondary)
                        Spacer(modifier = Modifier.height(4.dp))
                        Text(h.source, style = MaterialTheme.typography.labelMedium, color = palette.emeraldAccent)
                    }
                }
            }
            if (state.centralDb.dynamicDhikrs.isNotEmpty()) {
                item { Text("${strings.pick("Admin Zikr va Duolari", "Админ Зикр ва Дуолари", "Зикры и дуа", "Admin Dhikr & Duas")} (${state.centralDb.dynamicDhikrs.size})", style = MaterialTheme.typography.titleSmall, color = palette.emeraldAccent) }
                items(state.centralDb.dynamicDhikrs, key = { it.id }) { d ->
                    AsakaGlassCard(cornerRadius = 16.dp) {
                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text("${d.title} (${d.count}x)", style = MaterialTheme.typography.titleSmall, color = palette.textPrimary)
                            if (d.arabic.isNotBlank()) Text(d.arabic, fontSize = 20.sp, color = palette.goldAccent)
                            if (d.transliteration.isNotBlank()) Text(d.transliteration, style = MaterialTheme.typography.bodySmall, color = palette.emeraldAccent)
                            if (d.translation.isNotBlank()) Text(d.translation, style = MaterialTheme.typography.bodySmall, color = palette.textSecondary)
                        }
                    }
                }
            }
            item { Text(strings.pick("Kundalik Duolar", "Кундалик Дуолар", "Ежедневные дуа", "Daily Duas"), style = MaterialTheme.typography.titleSmall, color = palette.goldAccent) }
            items(AsakaCatalogData.authenticDuas) { d ->
                AsakaGlassCard(cornerRadius = 16.dp) {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(d.titleUz, style = MaterialTheme.typography.titleSmall, color = palette.textPrimary)
                        Text(d.arabic, fontSize = 20.sp, color = palette.goldAccent)
                        Text(d.transliteration, style = MaterialTheme.typography.bodySmall, color = palette.emeraldAccent)
                        Text(d.translationUz, style = MaterialTheme.typography.bodySmall, color = palette.textSecondary)
                    }
                }
            }
        }
    }
}

@Composable
private fun OfflineCenterModuleScreen(
    state: AsakaUiState,
    onBack: () -> Unit,
    onCancelDownload: (String) -> Unit,
    onRetryDownload: (DownloadTaskState) -> Unit,
    onDeleteDownloaded: (String) -> Unit,
    onClearAllDownloads: () -> Unit,
    onSyncNow: () -> Unit
) {
    val palette = LocalAsakaColors.current
    val strings = LocalAsakaStrings.current
    val totalMb = state.downloadedTracks.sumOf { it.second } / (1024.0 * 1024.0)

    Column(modifier = Modifier.fillMaxSize()) {
        ModuleTopBar(
            strings.pick("Oflayn Markaz & Download Manager", "Офлайн Марказ & Юклашлар", "Офлайн Центр и Загрузки", "Offline Center & Downloads"),
            strings.pick("Mushaf · Qori MP3 · SHA-256 · Bulut Sinxroni", "Мусҳаф · Қори MP3 · SHA-256 · Булут Синхрони", "Мусхаф · Аудио MP3 · SHA-256 · Синхронизация", "Mushaf · Qari MP3 · SHA-256 · Cloud Sync"),
            onBack
        )
        LazyColumn(
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 100.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            if (state.isLowStorage) {
                item {
                    AsakaGlassCard(borderColor = palette.danger) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Rounded.Warning, contentDescription = null, tint = palette.danger)
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                "${strings.pick("Xotira kam qoldi", "Хотира кам қолди", "Мало памяти", "Low storage")} (${state.freeStorageMb} MB).",
                                color = palette.danger,
                                style = MaterialTheme.typography.bodySmall
                            )
                        }
                    }
                }
            }
            item {
                AsakaGlassCard(elevated = true) {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(strings.pick("Oflayn Xotira Holati", "Офлайн Хотира Ҳолати", "Состояние офлайн-хранилища", "Offline Storage Status"), style = MaterialTheme.typography.titleSmall, color = palette.goldAccent)
                        Text("${strings.pick("Oflayn Mushaf suralari", "Офлайн Мусҳаф суралари", "Суры Мусхафа офлайн", "Offline Mushaf surahs")}: ${state.cachedMushafSurahs.size} / 114", style = MaterialTheme.typography.bodyMedium, color = palette.textPrimary)
                        Text("${strings.pick("Yuklangan Qori audiolari", "Юкланган Қори аудиолари", "Загруженные аудио", "Downloaded audio")}: ${state.downloadedTracks.size} (${"%.2f".format(totalMb)} MB)", style = MaterialTheme.typography.bodyMedium, color = palette.textPrimary)
                        Text("${strings.pick("Boʻsh xotira", "Бўш хотира", "Свободно", "Free")}: ${state.freeStorageMb} MB · ${strings.pick("Navbat", "Навбат", "Очередь", "Pending sync")}: ${state.pendingSyncCount}", style = MaterialTheme.typography.bodySmall, color = palette.textSecondary)
                        Spacer(modifier = Modifier.height(6.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Button(
                                onClick = onSyncNow,
                                colors = ButtonDefaults.buttonColors(containerColor = palette.goldAccent, contentColor = Color(0xFF031814))
                            ) {
                                Icon(Icons.Rounded.Sync, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(strings.pick("Hozir sinxronlash", "Ҳозир синхронлаш", "Синхронизировать", "Sync Now"))
                            }
                            if (state.downloadedTracks.isNotEmpty()) {
                                OutlinedButton(onClick = onClearAllDownloads) {
                                    Text(strings.pick("Tozalash", "Тозалаш", "Очистить", "Clear All"), color = palette.danger)
                                }
                            }
                        }
                    }
                }
            }

            val activeTasks = state.downloadTasks.values.filter { it.status != "COMPLETED" }
            if (activeTasks.isNotEmpty()) {
                item { Text("${strings.pick("Yuklash Navbati", "Юклаш Навбати", "Очередь загрузки", "Download Queue")} (${activeTasks.size})", style = MaterialTheme.typography.titleSmall, color = palette.goldAccent) }
                items(activeTasks, key = { it.trackKey }) { task ->
                    AsakaGlassCard(cornerRadius = 14.dp) {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Text(task.title, style = MaterialTheme.typography.titleSmall, color = palette.textPrimary, modifier = Modifier.weight(1f))
                                if (task.status == "DOWNLOADING" || task.status == "QUEUED") {
                                    IconButton(onClick = { onCancelDownload(task.trackKey) }) {
                                        Icon(Icons.Rounded.Close, contentDescription = "Pause", tint = palette.danger)
                                    }
                                } else {
                                    TextButton(onClick = { onRetryDownload(task) }) { Text(strings.pick("Qayta", "Қайта", "Повтор", "Retry"), color = palette.goldAccent) }
                                }
                            }
                            LinearProgressIndicator(
                                progress = { task.progressPercent / 100f },
                                modifier = Modifier.fillMaxWidth(),
                                color = palette.goldAccent
                            )
                            Text(task.error ?: "${task.status} · ${task.progressPercent}%", style = MaterialTheme.typography.labelMedium, color = if (task.error != null) palette.danger else palette.textSecondary)
                        }
                    }
                }
            }

            item { Text("${strings.pick("Yuklangan Audio Fayllar", "Юкланган Аудио Файллар", "Загруженные аудиофайлы", "Downloaded Audio Files")} (${state.downloadedTracks.size})", style = MaterialTheme.typography.titleSmall, color = palette.goldAccent) }
            items(state.downloadedTracks, key = { it.first }) { (key, bytes) ->
                AsakaGlassCard(cornerRadius = 14.dp) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(key, style = MaterialTheme.typography.titleSmall, color = palette.textPrimary)
                            Text("${"%.2f".format(bytes / (1024.0 * 1024.0))} MB · SHA-256 ✓", style = MaterialTheme.typography.labelMedium, color = palette.emeraldAccent)
                        }
                        IconButton(onClick = { onDeleteDownloaded(key) }) {
                            Icon(Icons.Rounded.Delete, contentDescription = "Delete", tint = palette.danger)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun AiAssistantModuleScreen(
    state: AsakaUiState,
    vm: AsakaAppViewModel,
    onBack: () -> Unit,
    onSendAi: (String) -> Unit,
    onRequestVoiceInput: () -> Unit,
    onOpenModule: (String) -> Unit
) {
    val palette = LocalAsakaColors.current
    val strings = LocalAsakaStrings.current
    var prompt by remember { mutableStateOf("") }
    var showConversations by remember { mutableStateOf(false) }
    val aiEnt = state.entitlements.firstOrNull { it.key == "ai_ustoz_unlimited" }
    val quotaSubtitle = when {
        state.subscription?.isPremium == true -> strings.pick("Premium · Cheksiz AI Agent v8", "Premium · Чексиз AI Агент v8", "Premium · Безлимитный AI v8", "Premium · Unlimited AI Agent v8")
        aiEnt != null && aiEnt.limit != null -> "${strings.pick("Bepul kvota", "Бепул квота", "Квота", "Free quota")}: ${aiEnt.remaining ?: 0}/${aiEnt.limit}"
        else -> strings.pick("Xavfsiz markaziy server AI Agent", "Хавфсиз марказий сервер AI Агент", "Серверный AI Агент", "Central Server AI Agent")
    }

    Column(modifier = Modifier.fillMaxSize()) {
        ModuleTopBar(strings.aiAssistant, quotaSubtitle, onBack)

        // Routing Mode Selector & Conversation Switcher
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            listOf(
                AiRoutingMode.AUTO to strings.pick("Avto", "Авто", "Авто", "Auto"),
                AiRoutingMode.FAST to strings.pick("Tezkor", "Тезкор", "Быстрый", "Fast"),
                AiRoutingMode.DEEP to strings.pick("Chuqur", "Чуқур", "Глубокий", "Deep")
            ).forEach { (mode, lbl) ->
                val active = state.aiRoutingMode == mode
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = if (active) palette.goldSoftBg else palette.glassSurface,
                    border = BorderStroke(1.dp, if (active) palette.goldAccent else palette.luminousBorder),
                    modifier = Modifier.clickable { vm.setAiRoutingMode(mode) }
                ) {
                    Text(lbl, color = if (active) palette.goldAccent else palette.textSecondary, style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp))
                }
            }
            Spacer(modifier = Modifier.weight(1f))
            IconButton(onClick = { vm.startNewAiConversation() }, modifier = Modifier.size(32.dp)) {
                Icon(Icons.Rounded.Add, contentDescription = "New chat", tint = palette.goldAccent)
            }
            if (state.aiConversations.isNotEmpty()) {
                TextButton(onClick = { showConversations = !showConversations }) {
                    Text("${strings.pick("Tarix", "Тарих", "История", "History")} (${state.aiConversations.size})", color = palette.emeraldAccent)
                }
            }
        }

        if (showConversations && state.aiConversations.isNotEmpty()) {
            LazyRow(
                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 4.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                items(state.aiConversations, key = { it.id }) { conv ->
                    val selected = conv.id == state.activeConversationId
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = if (selected) palette.emeraldSoftBg else palette.glassSurfaceElevated,
                        border = BorderStroke(1.dp, if (selected) palette.emeraldAccent else palette.luminousBorder),
                        modifier = Modifier.clickable {
                            vm.loadAiConversation(conv)
                            showConversations = false
                        }
                    ) {
                        Row(modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text(conv.title.take(26), style = MaterialTheme.typography.labelMedium, color = palette.textPrimary)
                            Spacer(modifier = Modifier.width(6.dp))
                            Icon(
                                Icons.Rounded.Close,
                                contentDescription = "Delete",
                                tint = palette.danger,
                                modifier = Modifier.size(14.dp).clickable { vm.deleteAiConversation(conv.id) }
                            )
                        }
                    }
                }
            }
        }

        LazyColumn(
            modifier = Modifier.weight(1f),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            if (state.aiMessages.isEmpty()) {
                item {
                    AsakaGlassCard(cornerRadius = 16.dp) {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text(
                                strings.pick("Assalomu alaykum! Qanday savolingiz bor?", "Ассалому алайкум! Қандай саволингиз бор?", "Ассаламу алейкум! Какой у вас вопрос?", "Assalomu alaykum! How can I help?"),
                                style = MaterialTheme.typography.titleSmall,
                                color = palette.goldAccent
                            )
                            Text(
                                strings.pick("Qurʼon, hadis, tajvid, hifz rejasi va namoz vaqtlari boʻyicha savol bering.", "Қуръон, ҳадис, тажвид, ҳифз режаси ва намоз вақтлари бўйича савол беринг.", "Спрашивайте о Коране, хадисах, таджвиде, хифзе и времени намаза.", "Ask about Qur'an, Hadith, Tajweed, Hifz, or Prayer times."),
                                style = MaterialTheme.typography.bodySmall,
                                color = palette.textSecondary
                            )
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                listOf(
                                    strings.pick("Tajvid nima?", "Тажвид нима?", "Что такое таджвид?", "What is Tajweed?"),
                                    strings.pick("Mulk surasi fazilati", "Мулк сураси фазилати", "Достоинства суры Мульк", "Virtues of Surah Al-Mulk")
                                ).forEach { chip ->
                                    Surface(
                                        shape = RoundedCornerShape(10.dp),
                                        color = palette.goldSoftBg,
                                        modifier = Modifier.clickable { onSendAi(chip) }
                                    ) {
                                        Text(chip, color = palette.goldAccent, style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp))
                                    }
                                }
                            }
                        }
                    }
                }
            }
            items(state.aiMessages, key = { it.id }) { msg ->
                val isUser = msg.role == "user"
                Column(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalAlignment = if (isUser) Alignment.End else Alignment.Start
                ) {
                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = if (isUser) palette.goldSoftBg else palette.glassSurfaceElevated,
                        border = BorderStroke(1.dp, if (isUser) palette.goldAccent else palette.luminousBorder),
                        modifier = Modifier.fillMaxWidth(0.9f)
                    ) {
                        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(
                                text = msg.text,
                                color = palette.textPrimary,
                                style = MaterialTheme.typography.bodyMedium
                            )
                            if (!isUser && (msg.modelUsed.isNotBlank() || msg.toolTrace.isNotEmpty())) {
                                Text(
                                    text = buildString {
                                        if (msg.modelUsed.isNotBlank()) append(msg.modelUsed)
                                        if (msg.reasoningTier.isNotBlank()) append(" · ${msg.reasoningTier}")
                                        if (msg.toolTrace.isNotEmpty()) append(" · ${msg.toolTrace.joinToString(", ") { it.labelUz }}")
                                    },
                                    style = MaterialTheme.typography.labelSmall,
                                    color = palette.textMuted
                                )
                            }
                            if (!isUser && !msg.escalationTicketId.isNullOrBlank()) {
                                Text(
                                    "🕌 ${strings.pick("Imom/Admin murojaat kodi", "Имом/Админ мурожаат коди", "Заявка Имаму", "Imam Ticket")}: #${msg.escalationTicketId}",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = palette.emeraldAccent
                                )
                            }
                            if (!isUser && msg.sources.isNotEmpty()) {
                                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                    msg.sources.take(3).forEach { src ->
                                        Text("📚 ${src.title}", style = MaterialTheme.typography.labelSmall, color = palette.goldAccent)
                                    }
                                }
                            }
                            if (!isUser && msg.actions.isNotEmpty()) {
                                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    items(msg.actions, key = { it.id }) { act ->
                                        OutlinedButton(onClick = { onOpenModule(act.targetTab) }) {
                                            Text(act.label, style = MaterialTheme.typography.labelMedium, color = palette.emeraldAccent)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
            if (state.isAiThinking) {
                item {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        CircularProgressIndicator(modifier = Modifier.size(18.dp), color = palette.goldAccent, strokeWidth = 2.dp)
                        Text(
                            strings.pick("AI Ustoz javob tayyorlamoqda...", "AI Устоз жавоб тайёрламоқда...", "AI Устаз готовит ответ...", "AI Ustoz is thinking..."),
                            style = MaterialTheme.typography.bodySmall,
                            color = palette.textSecondary
                        )
                    }
                }
            }
        }
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            IconButton(onClick = onRequestVoiceInput) {
                Icon(Icons.Rounded.Mic, contentDescription = "Voice", tint = palette.goldAccent)
            }
            OutlinedTextField(
                value = prompt,
                onValueChange = { prompt = it },
                placeholder = { Text(strings.pick("Savolingizni yozing...", "Саволингизни ёзинг...", "Введите вопрос...", "Type your question...")) },
                modifier = Modifier.weight(1f),
                maxLines = 3
            )
            Spacer(modifier = Modifier.width(6.dp))
            IconButton(
                onClick = {
                    val text = prompt.trim()
                    if (text.isNotBlank()) {
                        prompt = ""
                        onSendAi(text)
                    }
                },
                enabled = !state.isAiThinking
            ) {
                Icon(Icons.AutoMirrored.Rounded.Send, contentDescription = "Send", tint = palette.goldAccent)
            }
        }
    }
}
