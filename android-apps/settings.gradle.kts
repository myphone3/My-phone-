pluginManagement { repositories { google(); mavenCentral(); gradlePluginPortal() } }
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories { google(); mavenCentral() }
}
rootProject.name = "myphone-apps"
include(":web", ":store", ":gametv", ":couchtv", ":islandtv", ":ayalontv", ":kavtv", ":khamsintv")
