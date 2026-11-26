import { Redirect } from 'expo-router';

/** Request moderation is handled through the connected admin dashboard. */
export default function AdminDashboardRedirect() {
  return <Redirect href="/dua-request" />;
}
