import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  ImageBackground,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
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
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);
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

  async function submitAuth() {
    if (isRegistering) {
      if (password.length < 12 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) ||
        !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
        setError('Choisis un mot de passe de 12 caractères minimum, avec majuscule, minuscule, chiffre et symbole.');
        return;
      }
      if (password !== passwordConfirmation) {
        setError('Les deux mots de passe ne correspondent pas.');
        return;
      }
    }

    const signInGeneration = lifecycle.begin();
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch(`${getApiUrl()}/api/auth/${isRegistering ? 'register' : 'login'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });

      if (!response.ok) {
        if (response.status === 429) {
          throw new Error('Trop de tentatives. Réessaie dans une minute.');
        }
        if (isRegistering && response.status === 400) {
          const body = await response.json().catch(() => null) as { errors?: string[] } | null;
          if (body?.errors?.some((code) => code.includes('Duplicate'))) {
            throw new Error('Cette adresse e-mail possède déjà un compte. Connecte-toi plutôt.');
          }
          throw new Error('Inscription refusée. Vérifie ton adresse e-mail et les règles du mot de passe.');
        }
        throw new Error('Identifiants incorrects.');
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
      setPasswordConfirmation('');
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
        {!token ? (
          <ScrollView
            contentContainerStyle={styles.loginScroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.brandRow}>
              <BrandMark />
              <View style={styles.brandCopy}>
                <Text style={styles.brandName}>Clinic</Text>
                <Text style={styles.brandCaption}>BOOKING</Text>
              </View>
              <View style={styles.patientBadge}>
                <Text style={styles.patientBadgeText}>ESPACE PATIENT</Text>
              </View>
            </View>

            <ImageBackground
              source={require('./assets/doctor-patient.jpeg')}
              resizeMode="cover"
              style={styles.hero}
              imageStyle={styles.heroImage}
            >
              <View style={styles.heroShade} />
              <View style={styles.heroCopy}>
                <Text style={styles.heroEyebrow}>VOTRE SANTÉ, EN CONFIANCE</Text>
                <Text style={styles.heroTitle}>Prenez soin de vous.</Text>
                <Text style={styles.heroDescription}>Un suivi simple, au bon moment.</Text>
              </View>
            </ImageBackground>

            <View style={styles.loginHeading}>
              <Text style={styles.title}>{isRegistering ? 'Créer votre compte' : 'Ravi de vous revoir'}</Text>
              <Text style={styles.intro}>{isRegistering
                ? 'Votre espace patient est prêt en quelques instants.'
                : 'Connectez-vous pour retrouver vos rendez-vous.'}</Text>
            </View>

            <View style={styles.card}>
              <Text style={styles.fieldLabel}>Adresse e-mail</Text>
              <TextInput
                accessibilityLabel="Adresse e-mail"
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                onChangeText={setEmail}
                placeholder="nom@exemple.com"
                placeholderTextColor="#89938f"
                returnKeyType="next"
                style={styles.input}
                textContentType="emailAddress"
                value={email}
              />
              <Text style={[styles.fieldLabel, styles.passwordLabel]}>Mot de passe</Text>
              <TextInput
                accessibilityLabel="Mot de passe"
                autoComplete={isRegistering ? 'new-password' : 'current-password'}
                onChangeText={setPassword}
                onSubmitEditing={isRegistering ? undefined : submitAuth}
                placeholder="Votre mot de passe"
                placeholderTextColor="#89938f"
                returnKeyType="go"
                secureTextEntry
                style={styles.input}
                textContentType={isRegistering ? 'newPassword' : 'password'}
                value={password}
              />
              {isRegistering ? (
                <>
                  <Text style={[styles.fieldLabel, styles.passwordLabel]}>Confirmer le mot de passe</Text>
                  <TextInput
                    accessibilityLabel="Confirmer le mot de passe"
                    autoComplete="new-password"
                    onChangeText={setPasswordConfirmation}
                    onSubmitEditing={submitAuth}
                    placeholder="Saisis-le une seconde fois"
                    placeholderTextColor="#89938f"
                    returnKeyType="go"
                    secureTextEntry
                    style={styles.input}
                    textContentType="newPassword"
                    value={passwordConfirmation}
                  />
                  <Text style={styles.passwordHint}>12 caractères minimum, avec une majuscule, une minuscule, un chiffre et un symbole.</Text>
                </>
              ) : null}
              {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: submitting }}
                disabled={submitting}
                onPress={submitAuth}
                style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
              >
                {submitting
                  ? <ActivityIndicator color="#ffffff" />
                  : <><Text style={styles.buttonText}>{isRegistering ? 'Créer mon compte' : 'Se connecter'}</Text><Text style={styles.buttonArrow}>›</Text></>}
              </Pressable>
            </View>

            <View style={styles.authSwitchRow}>
              <Text style={styles.authSwitchText}>{isRegistering ? 'Tu as déjà un compte ?' : 'Pas encore de compte ?'}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setIsRegistering((current) => !current);
                  setPassword('');
                  setPasswordConfirmation('');
                  setError(null);
                }}
              >
                <Text style={styles.authSwitchAction}>{isRegistering ? 'Se connecter' : 'Créer un compte'}</Text>
              </Pressable>
            </View>

            <View style={styles.privacyNote}>
              <View style={styles.privacyDot} />
              <Text style={styles.privacyText}>Vos données de santé restent protégées.</Text>
            </View>
          </ScrollView>
        ) : (
          <ScrollView contentContainerStyle={styles.dashboardScroll} showsVerticalScrollIndicator={false}>
            <View style={styles.dashboardTop}>
              <View style={styles.brandInline}>
                <BrandMark small />
                <Text style={styles.brandName}>Clinic</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Se déconnecter"
                onPress={signOut}
                style={styles.logoutButton}
              >
                <Text style={styles.logoutText}>Quitter</Text>
              </Pressable>
            </View>
            <Text style={styles.dashboardEyebrow}>ESPACE PATIENT</Text>
            <Text style={styles.dashboardTitle}>Mes rendez-vous</Text>
            <Text style={styles.dashboardIntro}>Retrouvez ici le suivi de vos consultations.</Text>

            <View style={styles.sectionHeading}>
              <Text style={styles.sectionTitle}>À venir</Text>
              <View style={styles.countBadge}><Text style={styles.countText}>{appointments.length}</Text></View>
            </View>
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            {loading ? (
              <View style={styles.loadingCard}><ActivityIndicator size="large" color="#176b62" /></View>
            ) : appointments.length === 0 ? (
              <View style={styles.emptyCard}>
                <View style={styles.emptyIcon}><Text style={styles.emptyIconText}>+</Text></View>
                <Text style={styles.emptyTitle}>Votre agenda est libre</Text>
                <Text style={styles.empty}>Aucun rendez-vous à venir pour le moment.</Text>
                <Text style={styles.emptyFootnote}>Les prochaines consultations apparaîtront ici.</Text>
              </View>
            ) : (
              appointments.map((item) => <AppointmentCard key={item.id} item={item} />)
            )}
            <View style={styles.privacyNote}>
              <View style={styles.privacyDot} />
              <Text style={styles.privacyText}>Vos informations sont conservées en toute sécurité.</Text>
            </View>
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function BrandMark({ small = false }: { small?: boolean }) {
  return (
    <View style={[styles.brandMark, small && styles.brandMarkSmall]}>
      <View style={[styles.markHorizontal, small && styles.markHorizontalSmall]} />
      <View style={[styles.markVertical, small && styles.markVerticalSmall]} />
    </View>
  );
}

function AppointmentCard({ item }: { item: Appointment }) {
  const date = new Date(item.scheduledAt);
  const validDate = !Number.isNaN(date.getTime());
  const day = validDate ? date.toLocaleDateString('fr-FR', { day: '2-digit' }) : '—';
  const month = validDate ? date.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '') : '';
  const dateLabel = validDate
    ? date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
    : 'Date à confirmer';
  const timeLabel = validDate ? date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '';
  const status = item.status.toLowerCase();
  const statusLabel = status.includes('confirm') ? 'Confirmé' : status.includes('cancel') ? 'Annulé' : 'En attente';
  const cancelled = status.includes('cancel');

  return (
    <View style={styles.appointmentCard}>
      <View style={styles.dateTile}>
        <Text style={styles.dateDay}>{day}</Text>
        <Text style={styles.dateMonth}>{month}</Text>
      </View>
      <View style={styles.appointmentInfo}>
        <Text style={styles.appointmentDate}>{dateLabel}</Text>
        <Text style={styles.appointmentTime}>{timeLabel ? `${timeLabel} · ` : ''}Consultation médicale</Text>
        <View style={[styles.statusBadge, cancelled && styles.statusBadgeMuted]}>
          <View style={[styles.statusDot, cancelled && styles.statusDotMuted]} />
          <Text style={[styles.statusText, cancelled && styles.statusTextMuted]}>{statusLabel}</Text>
        </View>
      </View>
      <Text style={styles.appointmentChevron}>›</Text>
    </View>
  );
}

function Centered({ children }: { children: ReactNode }) {
  return <SafeAreaView style={styles.centered}>{children}</SafeAreaView>;
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#f7f8f6' },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f7f8f6' },
  container: { flex: 1 },
  loginScroll: { paddingHorizontal: 24, paddingTop: 18, paddingBottom: 28 },
  brandRow: { alignItems: 'center', flexDirection: 'row', marginBottom: 20 },
  brandMark: { alignItems: 'center', backgroundColor: '#e5f1ee', borderRadius: 15, height: 46, justifyContent: 'center', width: 46 },
  brandMarkSmall: { borderRadius: 12, height: 38, width: 38 },
  markHorizontal: { backgroundColor: '#176b62', borderRadius: 2, height: 5, position: 'absolute', width: 23 },
  markHorizontalSmall: { height: 4, width: 19 },
  markVertical: { backgroundColor: '#176b62', borderRadius: 2, height: 23, position: 'absolute', width: 5 },
  markVerticalSmall: { height: 19, width: 4 },
  brandCopy: { marginLeft: 11 },
  brandName: { color: '#17332f', fontSize: 19, fontWeight: '700', letterSpacing: -0.5 },
  brandCaption: { color: '#71817c', fontSize: 9, fontWeight: '700', letterSpacing: 1.7, marginTop: 1 },
  patientBadge: { backgroundColor: '#eaf2ef', borderRadius: 20, marginLeft: 'auto', paddingHorizontal: 12, paddingVertical: 8 },
  patientBadgeText: { color: '#27685f', fontSize: 9, fontWeight: '700', letterSpacing: 0.7 },
  hero: { height: 208, justifyContent: 'flex-end', overflow: 'hidden', borderRadius: 24 },
  heroImage: { borderRadius: 24 },
  heroShade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(12, 38, 35, 0.42)' },
  heroCopy: { padding: 20 },
  heroEyebrow: { color: '#d9ede7', fontSize: 10, fontWeight: '700', letterSpacing: 1.3 },
  heroTitle: { color: '#ffffff', fontSize: 27, fontWeight: '700', letterSpacing: -0.6, marginTop: 7 },
  heroDescription: { color: '#f0f7f4', fontSize: 13, marginTop: 5 },
  loginHeading: { marginBottom: 16, marginTop: 24 },
  title: { color: '#18332f', fontSize: 25, fontWeight: '700', letterSpacing: -0.6 },
  intro: { color: '#697873', fontSize: 14, lineHeight: 20, marginTop: 6 },
  card: { backgroundColor: '#ffffff', borderColor: '#edf0ed', borderRadius: 20, borderWidth: 1, padding: 18 },
  fieldLabel: { color: '#30433e', fontSize: 12, fontWeight: '600', marginBottom: 7 },
  passwordLabel: { marginTop: 14 },
  passwordHint: { color: '#79857f', fontSize: 11, lineHeight: 16, marginTop: 8 },
  input: { backgroundColor: '#f7f8f6', borderColor: '#e9eeea', borderRadius: 12, borderWidth: 1, color: '#18332f', fontSize: 15, minHeight: 50, paddingHorizontal: 14 },
  button: { alignItems: 'center', backgroundColor: '#176b62', borderRadius: 13, flexDirection: 'row', justifyContent: 'center', minHeight: 52, marginTop: 18 },
  buttonPressed: { backgroundColor: '#12574f', opacity: 0.92 },
  buttonText: { color: '#ffffff', fontSize: 15, fontWeight: '700' },
  buttonArrow: { color: '#ffffff', fontSize: 25, fontWeight: '300', marginLeft: 9, marginTop: -2 },
  authSwitchRow: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: 18 },
  authSwitchText: { color: '#697873', fontSize: 12, marginRight: 5 },
  authSwitchAction: { color: '#176b62', fontSize: 12, fontWeight: '700', paddingVertical: 6 },
  error: { color: '#a42f28', fontSize: 13, lineHeight: 18, marginTop: 10 },
  privacyNote: { alignItems: 'center', flexDirection: 'row', justifyContent: 'center', marginTop: 19 },
  privacyDot: { backgroundColor: '#4c9184', borderRadius: 4, height: 7, marginRight: 8, width: 7 },
  privacyText: { color: '#71817c', fontSize: 11 },
  dashboardScroll: { paddingHorizontal: 24, paddingBottom: 28, paddingTop: 18 },
  dashboardTop: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 32 },
  brandInline: { alignItems: 'center', flexDirection: 'row', gap: 9 },
  logoutButton: { backgroundColor: '#ffffff', borderColor: '#e8eeea', borderRadius: 18, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 9 },
  logoutText: { color: '#52645e', fontSize: 12, fontWeight: '600' },
  dashboardEyebrow: { color: '#418176', fontSize: 10, fontWeight: '700', letterSpacing: 1.4 },
  dashboardTitle: { color: '#18332f', fontSize: 29, fontWeight: '700', letterSpacing: -0.8, marginTop: 7 },
  dashboardIntro: { color: '#71817c', fontSize: 14, lineHeight: 21, marginTop: 8 },
  sectionHeading: { alignItems: 'center', flexDirection: 'row', marginBottom: 13, marginTop: 30 },
  sectionTitle: { color: '#203c36', fontSize: 17, fontWeight: '700' },
  countBadge: { alignItems: 'center', backgroundColor: '#e8f1ee', borderRadius: 10, height: 22, justifyContent: 'center', marginLeft: 9, minWidth: 26, paddingHorizontal: 7 },
  countText: { color: '#27685f', fontSize: 11, fontWeight: '700' },
  loadingCard: { alignItems: 'center', backgroundColor: '#ffffff', borderRadius: 18, padding: 36 },
  emptyCard: { alignItems: 'center', backgroundColor: '#ffffff', borderColor: '#edf0ed', borderRadius: 20, borderWidth: 1, paddingHorizontal: 20, paddingVertical: 28 },
  emptyIcon: { alignItems: 'center', backgroundColor: '#eaf3f0', borderRadius: 22, height: 44, justifyContent: 'center', width: 44 },
  emptyIconText: { color: '#328175', fontSize: 27, fontWeight: '300', marginTop: -2 },
  emptyTitle: { color: '#203c36', fontSize: 16, fontWeight: '700', marginTop: 14 },
  empty: { color: '#697873', fontSize: 13, lineHeight: 20, paddingTop: 7, textAlign: 'center' },
  emptyFootnote: { color: '#9aa49f', fontSize: 11, lineHeight: 17, marginTop: 4, textAlign: 'center' },
  appointmentCard: { alignItems: 'center', backgroundColor: '#ffffff', borderColor: '#edf0ed', borderRadius: 18, borderWidth: 1, flexDirection: 'row', marginBottom: 10, padding: 13 },
  dateTile: { alignItems: 'center', backgroundColor: '#eaf3f0', borderRadius: 13, justifyContent: 'center', minHeight: 58, width: 56 },
  dateDay: { color: '#1a655a', fontSize: 20, fontWeight: '700' },
  dateMonth: { color: '#4e8178', fontSize: 10, fontWeight: '700', marginTop: 1, textTransform: 'uppercase' },
  appointmentInfo: { flex: 1, marginLeft: 13 },
  appointmentDate: { color: '#233e38', fontSize: 13, fontWeight: '700', textTransform: 'capitalize' },
  appointmentTime: { color: '#77847f', fontSize: 11, marginTop: 4 },
  statusBadge: { alignItems: 'center', alignSelf: 'flex-start', backgroundColor: '#eaf4ef', borderRadius: 9, flexDirection: 'row', marginTop: 9, paddingHorizontal: 8, paddingVertical: 5 },
  statusBadgeMuted: { backgroundColor: '#f0f1ef' },
  statusDot: { backgroundColor: '#3c8c70', borderRadius: 3, height: 6, marginRight: 5, width: 6 },
  statusDotMuted: { backgroundColor: '#89938f' },
  statusText: { color: '#397660', fontSize: 10, fontWeight: '600' },
  statusTextMuted: { color: '#77817d' },
  appointmentChevron: { color: '#a0aaa5', fontSize: 22, marginLeft: 9 },
});
