import groovy.json.JsonSlurper

// עטיפות לאתרים (Trusted Web Activity): כל אפליקציה ב-store/apps.json שיש לה apk.v נבנית מכאן.
// גרסה חדשה לאייקון/לעטיפה: מעלים את v ב-store/apps.json. תוכן האתר מתעדכן לבד ולא צריך בנייה.
plugins { id("com.android.application") }

@Suppress("UNCHECKED_CAST")
val apps = (JsonSlurper().parse(rootProject.file("../store/apps.json")) as List<Map<String, Any>>)
    .filter { it["url"] != null && (it["apk"] as? Map<String, Any>)?.get("v") != null }

android {
    namespace = "com.myphone.web"
    compileSdk = 34
    defaultConfig { minSdk = 21; targetSdk = 34 }
    signingConfigs {
        create("release") { storeFile = rootProject.file("release.keystore"); storePassword = "shaon123456"; keyAlias = "shaon"; keyPassword = "shaon123456" }
    }
    buildTypes { release { isMinifyEnabled = false; signingConfig = signingConfigs.getByName("release") } }
    flavorDimensions += "app"
    productFlavors {
        for (a in apps) {
            @Suppress("UNCHECKED_CAST") val apk = a["apk"] as Map<String, Any>
            val url = a["url"] as String
            create(a["k"] as String) {
                dimension = "app"
                applicationId = apk["pkg"] as String
                versionCode = (apk["v"] as Number).toInt()
                versionName = "1.${apk["v"]}"
                resValue("string", "app_name", a["n"] as String)
                resValue("string", "asset_statements", "[{\\\"relation\\\": [\\\"delegate_permission/common.handle_all_urls\\\"], \\\"target\\\": {\\\"namespace\\\": \\\"web\\\", \\\"site\\\": \\\"${url.split("/").take(3).joinToString("/")}\\\"}}]")
                resValue("color", "theme", apk["color"] as String)
                manifestPlaceholders["url"] = url
                manifestPlaceholders["host"] = url.substringAfter("://").substringBefore("/")
            }
        }
    }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    lint { abortOnError = false; checkReleaseBuilds = false }
}

dependencies { implementation("com.google.androidbrowserhelper:androidbrowserhelper:2.5.0") }
