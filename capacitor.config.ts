const config = {
  appId: 'np.com.timesglobal.dclog',
  appName: 'Times Global DC Log',
  webDir: 'dist',
  server: {
    // Uses http scheme inside Android WebView so user-configured LAN http://<ip>:<port> servers work cleanly.
    androidScheme: 'http',
    cleartext: true,
  },
  android: {
    allowMixedContent: true,
  },
};

export default config;
