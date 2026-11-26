import { Redirect } from 'expo-router';

/** Naat catalog moderation is handled by the connected admin dashboard. */
export default function NaatAdminRedirect() {
  return <Redirect href="/(tabs)/naat" />;
}
