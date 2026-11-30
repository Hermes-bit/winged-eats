import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';

// Émulateur Android : 10.0.2.2 désigne le PC qui exécute le serveur (port 3000).
// Autre cible : flutter run --dart-define=APP_URL=https://hermes-bit.github.io/winged-eats/client/
const appUrl = String.fromEnvironment(
  'APP_URL',
  defaultValue: 'http://10.0.2.2:3000/client/',
);

void main() {
  runApp(const WingedEatsApp());
}

class WingedEatsApp extends StatelessWidget {
  const WingedEatsApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Winged Eats',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFFCE1126))),
      home: const AppShell(),
    );
  }
}

class AppShell extends StatefulWidget {
  const AppShell({super.key});

  @override
  State<AppShell> createState() => _AppShellState();
}

class _AppShellState extends State<AppShell> {
  late final WebViewController _controller;
  double _progress = 0;
  String? _error;

  @override
  void initState() {
    super.initState();
    _controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setNavigationDelegate(
        NavigationDelegate(
          onProgress: (p) => setState(() => _progress = p / 100),
          onPageFinished: (_) => setState(() => _progress = 1),
          onWebResourceError: (e) {
            // Erreur sur la page principale uniquement (pas sur les images ou scripts).
            if (e.isForMainFrame ?? false) {
              setState(() => _error = e.description);
            }
          },
        ),
      )
      ..loadRequest(Uri.parse(appUrl));
  }

  Future<bool> _onBack() async {
    if (await _controller.canGoBack()) {
      await _controller.goBack();
      return false;
    }
    return true;
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) async {
        if (didPop) return;
        if (await _onBack() && context.mounted) {
          Navigator.of(context).maybePop();
        }
      },
      child: Scaffold(
        body: SafeArea(
          child: Stack(
            children: [
              if (_error == null) WebViewWidget(controller: _controller),
              if (_error != null) _ErrorView(message: _error!, onRetry: _retry),
              if (_error == null && _progress < 1)
                LinearProgressIndicator(value: _progress == 0 ? null : _progress),
            ],
          ),
        ),
      ),
    );
  }

  void _retry() {
    setState(() {
      _error = null;
      _progress = 0;
    });
    _controller.loadRequest(Uri.parse(appUrl));
  }
}

class _ErrorView extends StatelessWidget {
  const _ErrorView({required this.message, required this.onRetry});

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.wifi_off, size: 48),
            const SizedBox(height: 12),
            Text('Connexion impossible', style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: 8),
            Text(message, textAlign: TextAlign.center),
            const SizedBox(height: 16),
            FilledButton(onPressed: onRetry, child: const Text('Réessayer')),
          ],
        ),
      ),
    );
  }
}
