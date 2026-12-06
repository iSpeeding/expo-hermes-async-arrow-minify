import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { api } from './api';

export default function App() {
  const [result, setResult] = useState('pending');

  useEffect(() => {
    api.load('signal').then(
      (value) => setResult(value === undefined ? 'undefined' : JSON.stringify(value)),
      (error) => setResult(`threw ${String(error)}`),
    );
  }, []);

  return (
    <View style={styles.container}>
      <Text style={styles.label}>api.load() resolved to:</Text>
      <Text testID="result" style={styles.result}>
        {result}
      </Text>
      <Text style={styles.label}>Expected: ["a","b"]</Text>
      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  label: { fontSize: 16 },
  result: { fontSize: 24, fontWeight: '600' },
});
