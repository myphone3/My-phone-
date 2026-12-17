plugins { id("com.android.application") }

android {
    namespace = "com.myphone.sulamot.tv"
    compileSdk = 34
    defaultConfig { applicationId = "com.myphone.sulamot.tv"; minSdk = 23; targetSdk = 34; versionCode = 1; versionName = "1.1" }
    signingConfigs {
        create("release") { storeFile = rootProject.file("release.keystore"); storePassword = "shaon123456"; keyAlias = "shaon"; keyPassword = "shaon123456" }
    }
    buildTypes { release { isMinifyEnabled = false; signingConfig = signingConfigs.getByName("release") } }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    lint { abortOnError = false; checkReleaseBuilds = false }
}
