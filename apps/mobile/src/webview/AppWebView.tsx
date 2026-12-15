import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { handleWebMessage } from '../bridge-handlers';
import { WEB_URL } from '../core/config';

export function AppWebView() {
  const onMessage = (event: WebViewMessageEvent) => {
    void handleWebMessage(event.nativeEvent.data, event.nativeEvent.url);
  };

  return (
    <SafeAreaView style={styles.container}>
      <WebView source={{ uri: WEB_URL }} onMessage={onMessage} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});
