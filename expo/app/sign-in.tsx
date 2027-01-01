import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View, type TextInputInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GoogleButton } from "@/components/GoogleButton";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { lovable, NativeSignInError } from "@/integrations/lovable";
import { readable } from "@/lib/layout";
import { signIn, signUp, useSession } from "@/lib/supabase-auth";

type Notice = { kind: "error" | "info"; text: string };

/** A plain sentence for a failed sign-in, never the raw error. */
function explain(e: unknown, creating: boolean): string {
  const raw = e instanceof Error ? e.message.toLowerCase() : "";
  if (raw.includes("invalid login")) return "That email and password don't match an account.";
  if (raw.includes("not confirmed")) return "Confirm your email first: open the link we sent you, then sign in.";
  if (raw.includes("already registered")) return "That email already has an account. Sign in instead.";
  if (raw.includes("password")) return "Choose a stronger password: at least 8 characters, and not a common one.";
  if (raw.includes("network") || raw.includes("fetch")) return "No connection. Check your internet and try again.";
  return creating ? "Couldn't create the account. Try again." : "Couldn't sign in. Try again.";
}

export default function SignInScreen() {
  const insets = useSafeAreaInsets();
  const { session } = useSession();
  const [creating, setCreating] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  // Signed in, by any method: back to where the person came from.
  useEffect(() => {
    if (session) router.back();
  }, [session]);

  const submit = async () => {
    const address = email.trim();
    if (!address || !password) return setNotice({ kind: "error", text: "Enter your email and password." });
    setBusy(true);
    setNotice(null);
    try {
      if (creating) {
        await signUp(address, password);
        setNotice({ kind: "info", text: "Check your email for a link to confirm your account, then sign in here." });
        setCreating(false);
      } else {
        await signIn(address, password);
      }
    } catch (e) {
      setNotice({ kind: "error", text: explain(e, creating) });
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    setBusy(true);
    setNotice(null);
    const result = await lovable.auth.signInWithOAuth("google");
    setBusy(false);
    if (!result.error) return;
    if (result.error instanceof NativeSignInError && result.error.code === "cancelled") return;
    setNotice({ kind: "error", text: "Couldn't sign in with Google. Try again." });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { padding: 20, paddingBottom: insets.bottom + 32, gap: 24 }]}
      >
        <Text className="text-muted-foreground">
          Use the same account as on the Tylers Mapping website. Your saved maps, drawings, places and collections appear in both.
        </Text>

        <GoogleButton onPress={google} disabled={busy} />

        <View className="gap-stack">
          <Input
            placeholder="Email"
            accessibilityLabel="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
          />
          <Input
            ref={passwordRef}
            placeholder="Password"
            accessibilityLabel="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete={creating ? "new-password" : "current-password"}
            textContentType={creating ? "newPassword" : "password"}
            returnKeyType="go"
            onSubmitEditing={submit}
          />
          {notice ? (
            <Text accessibilityLiveRegion="polite" className={notice.kind === "error" ? "text-destructive" : undefined}>
              {notice.text}
            </Text>
          ) : null}
        </View>

        <View className="gap-stack">
          <Button onPress={submit} disabled={busy} className="min-h-[52px]">
            {busy ? "One moment…" : creating ? "Create account" : "Sign in"}
          </Button>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setCreating((c) => !c);
              setNotice(null);
            }}
            className="min-h-[44px] items-center justify-center active:opacity-60"
          >
            <Text className="text-primary">{creating ? "I already have an account" : "Create a new account"}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
