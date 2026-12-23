package com.kernelrouter.android;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;
import android.view.Menu;
import android.view.MenuItem;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.webkit.CookieManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Locale;

/**
 * Minimal KernelRouter Android client.
 *
 * <p>The app is a WebView shell for a KernelRouter server that the operator runs
 * separately. It validates and stores only the server base URL in
 * SharedPreferences; it never embeds or injects credentials, tokens, or API keys.</p>
 */
public class MainActivity extends Activity {
    private static final String PREFS_NAME = "kernelrouter_prefs";
    private static final String KEY_SERVER_URL = "server_url";
    private static final String USER_AGENT_SUFFIX = "KernelRouter-Android";
    private static final int FILE_CHOOSER_REQUEST_CODE = 4101;
    private static final int MENU_ID_SERVER_SETTINGS = Menu.FIRST + 1;

    private SharedPreferences preferences;
    private View setupPanel;
    private View webContainer;
    private EditText serverUrlInput;
    private TextView setupError;
    private WebView webView;
    private ProgressBar progressBar;
    private View errorPanel;
    private TextView errorMessage;
    private String serverUrl;
    private ValueCallback<Uri[]> filePathCallback;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);

        preferences = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);

        setupPanel = findViewById(R.id.setup_panel);
        webContainer = findViewById(R.id.web_container);
        serverUrlInput = findViewById(R.id.server_url_input);
        setupError = findViewById(R.id.setup_error);
        webView = findViewById(R.id.web_view);
        progressBar = findViewById(R.id.progress_bar);
        errorPanel = findViewById(R.id.error_panel);
        errorMessage = findViewById(R.id.error_message);

        configureWebView();
        wireControls();

        String savedUrl = normalizeServerUrl(preferences.getString(KEY_SERVER_URL, null));
        if (savedUrl != null) {
            serverUrl = savedUrl;
            showWebView();
            webView.loadUrl(savedUrl);
        } else {
            if (preferences.contains(KEY_SERVER_URL)) {
                preferences.edit().remove(KEY_SERVER_URL).apply();
            }
            showSetup();
        }
    }

    private void configureWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setUserAgentString(settings.getUserAgentString() + " " + USER_AGENT_SUFFIX);

        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(webView, false);

        webView.setVerticalScrollBarEnabled(true);
        webView.setHorizontalScrollBarEnabled(false);
        webView.setWebViewClient(new KernelRouterWebViewClient());
        webView.setWebChromeClient(new KernelRouterWebChromeClient());
    }

    private void wireControls() {
        Button connectButton = findViewById(R.id.connect_button);
        Button retryButton = findViewById(R.id.retry_button);
        Button changeServerButton = findViewById(R.id.change_server_button);

        connectButton.setOnClickListener(v -> connectFromInput());
        serverUrlInput.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_GO || actionId == EditorInfo.IME_ACTION_DONE) {
                connectFromInput();
                return true;
            }
            return false;
        });
        retryButton.setOnClickListener(v -> retryConnection());
        changeServerButton.setOnClickListener(v -> openServerSettings());
    }

    private void connectFromInput() {
        String raw = serverUrlInput.getText() == null ? null : serverUrlInput.getText().toString();
        String normalized = normalizeServerUrl(raw);
        if (normalized == null) {
            String message = getString(R.string.setup_error_invalid_url);
            setupError.setText(message);
            setupError.setVisibility(View.VISIBLE);
            serverUrlInput.setError(message);
            return;
        }

        setupError.setVisibility(View.GONE);
        serverUrlInput.setError(null);
        hideKeyboard();
        preferences.edit().putString(KEY_SERVER_URL, normalized).apply();
        serverUrl = normalized;
        showWebView();
        webView.loadUrl(normalized);
    }

    private void retryConnection() {
        if (serverUrl == null) {
            showSetup();
            return;
        }
        errorPanel.setVisibility(View.GONE);
        progressBar.setVisibility(View.VISIBLE);
        String current = webView.getUrl();
        String target =
                current == null || current.isEmpty() || "about:blank".equals(current)
                        ? serverUrl
                        : current;
        webView.loadUrl(target);
    }

    private void openServerSettings() {
        if (serverUrl != null && !serverUrl.isEmpty()) {
            serverUrlInput.setText(serverUrl);
        }
        if (webView != null) {
            webView.stopLoading();
            webView.loadUrl("about:blank");
        }
        setupError.setVisibility(View.GONE);
        setupError.setText("");
        serverUrlInput.setError(null);
        showSetup();
    }

    private void showSetup() {
        webContainer.setVisibility(View.GONE);
        errorPanel.setVisibility(View.GONE);
        progressBar.setVisibility(View.GONE);
        setupPanel.setVisibility(View.VISIBLE);
    }

    private void showWebView() {
        setupPanel.setVisibility(View.GONE);
        webContainer.setVisibility(View.VISIBLE);
        errorPanel.setVisibility(View.GONE);
        progressBar.setVisibility(View.VISIBLE);
    }

    private void showErrorState(CharSequence description) {
        String message = getString(R.string.error_message_with_url, serverUrl == null ? "" : serverUrl);
        if (description != null) {
            String detail = description.toString().trim();
            if (!detail.isEmpty()) {
                message = message + "\n\n" + detail;
            }
        }
        errorMessage.setText(message);
        errorPanel.setVisibility(View.VISIBLE);
        progressBar.setVisibility(View.GONE);
    }

    private void hideKeyboard() {
        InputMethodManager imm = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
        if (imm != null && serverUrlInput.getWindowToken() != null) {
            imm.hideSoftInputFromWindow(serverUrlInput.getWindowToken(), 0);
        }
    }

    private boolean handleUrl(Uri uri) {
        if (uri == null) {
            return true;
        }
        if (isSameOrigin(uri)) {
            return false;
        }
        String scheme = uri.getScheme();
        if ("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme)) {
            openExternal(uri);
        }
        return true;
    }

    private boolean isSameOrigin(Uri candidate) {
        if (serverUrl == null || candidate == null) {
            return false;
        }
        Uri base = Uri.parse(serverUrl);
        String candidateScheme = candidate.getScheme();
        String baseScheme = base.getScheme();
        String candidateHost = candidate.getHost();
        String baseHost = base.getHost();
        if (candidateScheme == null
                || baseScheme == null
                || candidateHost == null
                || baseHost == null) {
            return false;
        }
        if (!candidateScheme.equalsIgnoreCase(baseScheme)) {
            return false;
        }
        if (!candidateHost.equalsIgnoreCase(baseHost)) {
            return false;
        }
        return effectivePort(candidate) == effectivePort(base);
    }

    private static int effectivePort(Uri uri) {
        int port = uri.getPort();
        if (port != -1) {
            return port;
        }
        String scheme = uri.getScheme();
        if ("https".equalsIgnoreCase(scheme)) {
            return 443;
        }
        if ("http".equalsIgnoreCase(scheme)) {
            return 80;
        }
        return -1;
    }

    private void openExternal(Uri uri) {
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            intent.addCategory(Intent.CATEGORY_BROWSABLE);
            startActivity(intent);
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, R.string.external_link_unavailable, Toast.LENGTH_SHORT).show();
        }
    }

    private static String normalizeServerUrl(String raw) {
        if (raw == null) {
            return null;
        }
        String trimmed = raw.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        try {
            URI uri = new URI(trimmed);
            String scheme = uri.getScheme();
            if (scheme == null) {
                return null;
            }
            scheme = scheme.toLowerCase(Locale.ROOT);
            if (!"http".equals(scheme) && !"https".equals(scheme)) {
                return null;
            }
            if (uri.getUserInfo() != null) {
                return null;
            }
            if (uri.getQuery() != null || uri.getFragment() != null) {
                return null;
            }
            String host = uri.getHost();
            if (host == null || host.isEmpty()) {
                return null;
            }
            int port = uri.getPort();
            if (port == -1) {
                port = "https".equals(scheme) ? 443 : 80;
            }
            if (port < 1 || port > 65535) {
                return null;
            }
            String path = uri.getPath();
            if (path == null) {
                path = "";
            }
            while (path.endsWith("/")) {
                path = path.substring(0, path.length() - 1);
            }
            String authority = host;
            if (authority.contains(":") && !authority.startsWith("[")) {
                authority = "[" + authority + "]";
            }
            boolean isDefaultPort =
                    ("http".equals(scheme) && port == 80)
                            || ("https".equals(scheme) && port == 443);
            String portPart = isDefaultPort ? "" : ":" + port;
            return scheme + "://" + authority + portPart + path;
        } catch (URISyntaxException e) {
            return null;
        }
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        if (webContainer.getVisibility() == View.VISIBLE && webView.canGoBack()) {
            webView.goBack();
            return;
        }
        super.onBackPressed();
    }

    @Override
    public boolean onCreateOptionsMenu(Menu menu) {
        menu.add(Menu.NONE, MENU_ID_SERVER_SETTINGS, Menu.NONE, R.string.server_settings_menu);
        return true;
    }

    @Override
    public boolean onOptionsItemSelected(MenuItem item) {
        if (item.getItemId() == MENU_ID_SERVER_SETTINGS) {
            openServerSettings();
            return true;
        }
        return super.onOptionsItemSelected(item);
    }

    @Override
    protected void onDestroy() {
        if (filePathCallback != null) {
            filePathCallback.onReceiveValue(null);
            filePathCallback = null;
        }
        if (webView != null) {
            webView.stopLoading();
            webView.destroy();
        }
        super.onDestroy();
    }

    private final class KernelRouterWebViewClient extends WebViewClient {
        @Override
        public void onPageStarted(WebView view, String url, Bitmap favicon) {
            progressBar.setVisibility(View.VISIBLE);
            errorPanel.setVisibility(View.GONE);
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            progressBar.setVisibility(View.GONE);
        }

        @Override
        public void onReceivedError(
                WebView view, WebResourceRequest request, WebResourceError error) {
            if (request != null && request.isForMainFrame()) {
                showErrorState(error == null ? null : error.getDescription());
            }
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return handleUrl(request == null ? null : request.getUrl());
        }
    }

    private final class KernelRouterWebChromeClient extends WebChromeClient {
        @Override
        public void onProgressChanged(WebView view, int newProgress) {
            progressBar.setProgress(newProgress);
        }

        @Override
        @SuppressWarnings("deprecation")
        public boolean onShowFileChooser(
                WebView view,
                ValueCallback<Uri[]> callback,
                FileChooserParams fileChooserParams) {
            if (filePathCallback != null) {
                filePathCallback.onReceiveValue(null);
                filePathCallback = null;
            }
            Intent intent = fileChooserParams.createIntent();
            if (intent == null) {
                callback.onReceiveValue(null);
                return false;
            }
            filePathCallback = callback;
            try {
                startActivityForResult(intent, FILE_CHOOSER_REQUEST_CODE);
                return true;
            } catch (ActivityNotFoundException e) {
                filePathCallback = null;
                callback.onReceiveValue(null);
                Toast.makeText(
                                MainActivity.this,
                                R.string.file_chooser_unavailable,
                                Toast.LENGTH_SHORT)
                        .show();
                return false;
            }
        }
    }

    @SuppressWarnings("deprecation")
    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode != FILE_CHOOSER_REQUEST_CODE) {
            super.onActivityResult(requestCode, resultCode, data);
            return;
        }
        if (filePathCallback == null) {
            return;
        }
        Uri[] results = WebChromeClient.FileChooserParams.parseResult(resultCode, data);
        filePathCallback.onReceiveValue(results);
        filePathCallback = null;
    }
}
