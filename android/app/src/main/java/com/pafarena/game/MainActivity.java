package com.pafarena.game;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ComponentCallbacks2;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.webkit.WebViewAssetLoader;

/** Lance le jeu (fichiers embarqués dans l'APK) en plein écran, dans une WebView. */
public class MainActivity extends Activity {
    private static final String URL = "https://appassets.androidplatform.net/assets/index.html";
    private WebView web;
    private WebViewAssetLoader loader;
    private PowerManager power;
    private Object thermalListener;   // PowerManager.OnThermalStatusChangedListener (Android 10+)

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON | WindowManager.LayoutParams.FLAG_FULLSCREEN);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
        // Sert les fichiers de l'APK sur une adresse https locale : fetch() des modèles 3D fonctionne normalement
        loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        power = (PowerManager) getSystemService(POWER_SERVICE);
        createWeb(saved);
        hideBars();
        listenThermal();
    }

    /** Crée la WebView du jeu (aussi utilisé pour repartir proprement si le moteur de rendu s'arrête). */
    @SuppressLint("SetJavaScriptEnabled")
    private void createWeb(Bundle saved) {
        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);           // sauvegarde de la progression (localStorage)
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                return loader.shouldInterceptRequest(req.getUrl());
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                sendVersion();   // numéro de version affiché dans Réglages › À propos
                sendThermal();   // état thermique courant dès le chargement
            }

            /**
             * Le processus de rendu de la WebView s'est arrêté (manque de mémoire, plantage du GPU...).
             * Sans ce traitement, Android ferme toute l'application. On recrée la WebView et on recharge :
             * la progression est dans localStorage, seule la partie en cours est perdue.
             */
            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                if (view != web) return true;
                ViewGroup parent = (ViewGroup) view.getParent();
                if (parent != null) parent.removeView(view);
                view.destroy();
                web = null;
                createWeb(null);
                hideBars();
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient());

        if (saved != null) web.restoreState(saved);
        else web.loadUrl(URL);
    }

    private void js(String code) {
        if (web != null) web.evaluateJavascript("(function(){try{" + code + "}catch(e){}})()", null);
    }

    /**
     * Android 10+ : transmet l'état thermique au jeu (0 = normal … 3 = sévère et plus).
     * Le jeu ne contrôle pas la température : il réduit seulement sa charge quand le système signale une chauffe.
     */
    private void listenThermal() {
        if (Build.VERSION.SDK_INT < 29 || power == null) return;
        PowerManager.OnThermalStatusChangedListener l = status -> js("window.__pafThermal&&window.__pafThermal(" + status + ")");
        power.addThermalStatusListener(l);
        thermalListener = l;
    }

    private void sendVersion() {
        try {
            String v = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            if (v != null) js("window.__pafVer&&window.__pafVer('" + v.replaceAll("[^0-9A-Za-z._-]", "") + "')");
        } catch (Exception ignored) { }
    }

    private void sendThermal() {
        if (Build.VERSION.SDK_INT < 29 || power == null) return;
        js("window.__pafThermal&&window.__pafThermal(" + power.getCurrentThermalStatus() + ")");
    }

    private void hideBars() {
        View d = getWindow().getDecorView();
        d.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideBars();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (web != null) web.saveState(out);
    }

    /** Arrière-plan : partie en pause, son suspendu, minuteurs JavaScript arrêtés (batterie, chauffe). */
    @Override
    protected void onPause() {
        super.onPause();
        if (web == null) return;
        js("window.__pafPause&&window.__pafPause()");
        web.onPause();
        web.pauseTimers();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) {
            web.resumeTimers();
            web.onResume();
            js("window.__pafResume&&window.__pafResume()");
        }
        sendThermal();
        hideBars();
    }

    /** Le système manque de mémoire : le jeu libère la mémoire GPU des textures inutilisées. */
    @Override
    @SuppressWarnings("deprecation")
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level >= ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW) js("window.__pafTrim&&window.__pafTrim()");
    }

    /** Retour : met le jeu en pause pendant une partie, sinon quitte l'application. */
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web == null) { finish(); return; }
        // Le jeu décide : pause en partie, retour à l'écran précédent dans les menus ; sinon on quitte.
        web.evaluateJavascript(
                "(function(){try{if(window.__pafBack)return window.__pafBack()?1:0;var A=window.__paf;if(A&&A.G&&(A.G.state==='play'||A.G.state==='dead')){"
                        + "dispatchEvent(new KeyboardEvent('keydown',{code:'Escape'}));return 1}}catch(e){}return 0})()",
                v -> { if (!"1".equals(v)) finish(); });
    }

    @Override
    protected void onDestroy() {
        if (Build.VERSION.SDK_INT >= 29 && power != null && thermalListener != null)
            power.removeThermalStatusListener((PowerManager.OnThermalStatusChangedListener) thermalListener);
        if (web != null) web.destroy();
        super.onDestroy();
    }
}
