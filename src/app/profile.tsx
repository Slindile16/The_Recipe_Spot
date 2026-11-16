import React from 'react';
import { useRouter } from 'expo-router';
import AccountScreen from '../components/AccountScreen';

export default function ProfilePage() {
  const router = useRouter();

  return <AccountScreen onClose={() => router.replace('/')} />;
}
