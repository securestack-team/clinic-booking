import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { SessionLifecycle } from './session-lifecycle.cjs';

type AuthResponse = {
  accessToken: string;
  expiresAtUtc: string;
  role: string;
};

type Appointment = {
  id: string;
  doctorId: string;
  scheduledAt: string;
  status: string;
};

const TOKEN_KEY = 'clinic-booking-access-token';
const API_URL = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');

function getApiUrl(): string {
  if (!API_URL || !API_URL.startsWith('https://')) {
    throw new Error('Configure EXPO_PUBLIC_API_URL avec une URL HTTPS.');
  }

  return API_URL;
}

async function fetchAppointments(token: string): Promise<Appointment[]> {
  const response = await fetch(`${getApiUrl()}/api/appointments`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    throw new Error(response.status === 401 ? 'SESSION_EXPIRED' : 'Impossible de charger les rendez-vous.');
  }

  return response.json() as Promise<Appointment[]>;
}

export default function App() {
  const sessionLifecycle = useRef<SessionLifecycle | null>(null);
  if (!sessionLifecycle.current) sessionLifecycle.current = new SessionLifecycle();
  const lifecycle = sessionLifecycle.current;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [sessionReady, setSessionReady] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    SecureStore.getItemAsync(TOKEN_KEY)
      .then((storedToken) => {
        if (active) setToken(storedToken);
      })
      .catch(() => {
        if (active) setError('Le stockage sécurisé est indisponible sur cet appareil.');
      })
      .finally(() => {
        if (active) {
          setSessionReady(true);
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!token) {
      setAppointments([]);
      if (sessionReady) setLoading(false);
      return;
    }

    let active = true;
    const requestGeneration = lifecycle.snapshot();
    setLoading(true);
    fetchAppointments(token)
      .then((items) => {
        if (active && lifecycle.isCurrent(requestGeneration)) {
          setAppointments(items);
          setError(null);
        }
      })
      .catch(async (cause: unknown) => {
        const message = cause instanceof Error ? cause.message : 'Une erreur est survenue.';
        if (message === 'SESSION_EXPIRED' && active && lifecycle.isCurrent(requestGeneration)) {
          try {
            await lifecycle.enqueue(async () => {
              if (active && lifecycle.isCurrent(requestGeneration)) {
                await SecureStore.deleteItemAsync(TOKEN_KEY);
              }
            });
          } catch {
            if (active && lifecycle.isCurrent(requestGeneration)) {
              setError('La session a expiré et le stockage sécurisé n’a pas pu être nettoyé.');
            }
          } finally {
            if (active && lifecycle.isCurrent(requestGeneration)) {
              lifecycle.begin();
              setToken(null);
              setAppointments([]);
            }
          }
        } else if (active && lifecycle.isCurrent(requestGeneration)) {
          setError(message);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [lifecycle, sessionReady, token]);

  async function signIn() {
    const signInGeneration = lifecycle.begin();
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch(`${getApiUrl()}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });

      if (!response.ok) {
        throw new Error(response.status === 429
          ? 'Trop de tentatives. Réessaie dans une minute.'
          : 'Identifiants incorrects.');
      }

      const auth = (await response.json()) as AuthResponse;
      if (auth.role !== 'Patient' || !auth.accessToken) {
        throw new Error('Cette application est réservée aux comptes patients.');
      }

      await lifecycle.enqueue(async () => {
        if (lifecycle.isCurrent(signInGeneration)) {
          await SecureStore.setItemAsync(TOKEN_KEY, auth.accessToken);
        }
      });
      if (!lifecycle.isCurrent(signInGeneration)) return;
      setPassword('');
      setToken(auth.accessToken);
    } catch (cause) {
      if (lifecycle.isCurrent(signInGeneration)) {
        setError(cause instanceof Error ? cause.message : 'Connexion impossible.');
      }
    } finally {
      if (lifecycle.isCurrent(signInGeneration)) setSubmitting(false);
    }
  }

  async function signOut() {
    const signOutGeneration = lifecycle.begin();
    setToken(null);
    setAppointments([]);
    setLoading(false);
    setError(null);
    try {
      await lifecycle.enqueue(() => SecureStore.deleteItemAsync(TOKEN_KEY));
    } catch {
      if (lifecycle.isCurrent(signOutGeneration)) {
        setError('Impossible de nettoyer la session du stockage sécurisé.');
      }
    }
  }

  if (!sessionReady && !token) {
    return <Centered><ActivityIndicator size="large" color="#176b62" /></Centered>;
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" />
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <Text style={styles.eyebrow}>CLINIQUE · ESPACE PATIENT</Text>
          <Text style={styles.title}>{token ? 'Mes rendez-vous' : 'Bienvenue'}</Text>
        </View>

        {!token ? (
          <View style={styles.card}>
            <Text style={styles.subtitle}>Connectez-vous à votre compte</Text>
            <TextInput
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              onChangeText={setEmail}
              placeholder="Adresse e-mail"
              placeholderTextColor="#7a8582"
              style={styles.input}
              value={email}
            />
            <TextInput
              autoComplete="current-password"
              onChangeText={setPassword}
              onSubmitEditing={signIn}
              placeholder="Mot de passe"
              placeholderTextColor="#7a8582"
              secureTextEntry
              style={styles.input}
              value={password}
            />
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            <Pressable disabled={submitting} onPress={signIn} style={styles.button}>
              {submitting
                ? <ActivityIndicator color="#ffffff" />
                : <Text style={styles.buttonText}>Se connecter</Text>}
            </Pressable>
          </View>
        ) : (
          <View style={styles.content}>
            <View style={styles.listHeading}>
              <Text style={styles.subtitle}>À venir</Text>
              <Pressable onPress={signOut} accessibilityRole="button">
                <Text style={styles.link}>Déconnexion</Text>
              </Pressable>
            </View>
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            {loading ? (
              <ActivityIndicator size="large" color="#176b62" />
            ) : (
              <FlatList
                data={appointments}
                keyExtractor={(item) => item.id}
                ListEmptyComponent={<Text style={styles.empty}>Aucun rendez-vous pour le moment.</Text>}
                renderItem={({ item }) => (
                  <View style={styles.appointment}>
                    <View>
                      <Text style={styles.date}>{new Date(item.scheduledAt).toLocaleString()}</Text>
                      <Text style={styles.detail}>Médecin · {item.doctorId}</Text>
                    </View>
                    <Text style={styles.status}>{item.status}</Text>
                  </View>
                )}
              />
            )}
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Centered({ children }: { children: ReactNode }) {
  return <SafeAreaView style={styles.centered}>{children}</SafeAreaView>;
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#f3f5f1' },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f3f5f1' },
  container: { flex: 1, paddingHorizontal: 24, paddingTop: 42 },
  header: { marginBottom: 28 },
  eyebrow: { color: '#176b62', fontSize: 12, fontWeight: '700', letterSpacing: 1.1 },
  title: { color: '#172a27', fontSize: 30, fontWeight: '700', marginTop: 8 },
  card: { backgroundColor: '#ffffff', borderRadius: 18, padding: 22, gap: 14 },
  content: { flex: 1 },
  listHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  subtitle: { color: '#172a27', fontSize: 18, fontWeight: '600' },
  input: { backgroundColor: '#f3f5f1', borderRadius: 10, color: '#172a27', fontSize: 16, padding: 14 },
  button: { alignItems: 'center', backgroundColor: '#176b62', borderRadius: 10, justifyContent: 'center', minHeight: 50, marginTop: 4 },
  buttonText: { color: '#ffffff', fontSize: 16, fontWeight: '700' },
  error: { color: '#a42f28', fontSize: 14, marginVertical: 8 },
  link: { color: '#176b62', fontSize: 14, fontWeight: '600' },
  empty: { color: '#52615d', paddingVertical: 20 },
  appointment: { alignItems: 'center', backgroundColor: '#ffffff', borderRadius: 14, flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10, padding: 16 },
  date: { color: '#172a27', fontSize: 16, fontWeight: '600' },
  detail: { color: '#52615d', fontSize: 13, marginTop: 5 },
  status: { color: '#176b62', fontSize: 12, fontWeight: '700' },
});
