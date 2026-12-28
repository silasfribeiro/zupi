// App Android do Zupi: abre o site (PWA) em tela cheia, como app (Trusted Web Activity).
// O conteúdo vem de https://silasfribeiro.github.io/zupi/ e se atualiza sozinho.
plugins {
    id("com.android.application")
}

android {
    namespace = "io.github.silasfribeiro.zupi"
    compileSdk = 35

    defaultConfig {
        applicationId = "io.github.silasfribeiro.zupi"
        minSdk = 24
        targetSdk = 35
        versionCode = (System.getenv("ZUPI_VERSION_CODE") ?: "1").toInt()
        versionName = "1.0." + (System.getenv("ZUPI_VERSION_CODE") ?: "1")
    }

    signingConfigs {
        create("release") {
            val ks = System.getenv("ZUPI_KEYSTORE")
            if (ks != null) {
                storeFile = file(ks)
                storeType = "pkcs12"
                storePassword = System.getenv("ZUPI_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("ZUPI_KEY_ALIAS") ?: "zupi"
                keyPassword = System.getenv("ZUPI_KEYSTORE_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = if (System.getenv("ZUPI_KEYSTORE") != null) signingConfigs.getByName("release") else signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("com.google.androidbrowserhelper:androidbrowserhelper:2.5.0")
    // Localização (para reconhecer o mercado): o Chrome pede ao app, e o app pede ao Android.
    implementation("com.google.androidbrowserhelper:locationdelegation:1.1.1")
}
