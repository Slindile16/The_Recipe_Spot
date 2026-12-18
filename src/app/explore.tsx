import { Redirect } from 'expo-router';

// Preserve old links while recipe discovery lives on the home screen.
export default function ExplorePage() {
  return <Redirect href="/" />;
}
