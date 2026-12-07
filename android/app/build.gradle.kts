import java.util.Properties

plugins {
    id("com.android.application")
}

// Release signing lives outside git, in keystore.properties next to this project:
//   storeFile=release.jks  storePassword=…  keyAlias=playbox  keyPassword=…
// Without it, release builds are signed with the debug key (fine for testing, not for the store).
val keys = Properties().apply {
    val f = rootProject.file("keystore.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}

android {
    namespace = "net.ostris.playbox"
    compileSdk = 37

    defaultConfig {
        applicationId = "net.ostris.playbox"
        minSdk = 26
        targetSdk = 37
        versionCode = 1
        versionName = "0.1.0"
    }

    signingConfigs {
        if (keys.isNotEmpty()) create("release") {
            storeFile = rootProject.file(keys.getProperty("storeFile"))
            storePassword = keys.getProperty("storePassword")
            keyAlias = keys.getProperty("keyAlias")
            keyPassword = keys.getProperty("keyPassword")
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.findByName("release") ?: signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    // MP3s are already compressed; storing them as-is keeps the APK the same size and loads faster.
    androidResources {
        noCompress += listOf("mp3")
    }

    dependenciesInfo {
        includeInApk = false
        includeInBundle = false
    }
}
