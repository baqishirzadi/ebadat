import { Redirect } from 'expo-router';

/** Request replies are managed through the connected admin dashboard. */
export default function AdminRequestRedirect() {
  return <Redirect href="/dua-request" />;
}
