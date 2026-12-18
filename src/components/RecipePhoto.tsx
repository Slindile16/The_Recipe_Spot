import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, Text, View, type ImageStyle, type StyleProp } from 'react-native';
import { isBrowserStoredPhoto, loadBrowserPhoto } from '../lib/recipePhotoStorage';

type Props = {
  uri: string;
  style: StyleProp<ImageStyle>;
  resizeMode?: 'cover' | 'contain';
  onPress?: () => void;
  label?: string;
};

export default function RecipePhoto(props: Props) {
  return <PhotoContent key={props.uri} {...props} />;
}

function PhotoContent({ uri, style, resizeMode = 'cover', onPress, label }: Props) {
  const [resolved, setResolved] = useState<string | undefined>(
    Platform.OS === 'web' && isBrowserStoredPhoto(uri) ? undefined : uri
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl: string | undefined;
    if (Platform.OS !== 'web' || !isBrowserStoredPhoto(uri)) {
      return;
    }
    loadBrowserPhoto(uri).then(url => {
      if (active) {
        objectUrl = url;
        setResolved(url);
      } else {
        URL.revokeObjectURL(url);
      }
    }).catch(() => { if (active) setFailed(true); });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [uri]);

  const body = resolved && !failed
    ? <Image source={{ uri: resolved }} style={style} resizeMode={resizeMode} onError={() => setFailed(true)} accessibilityLabel={label ?? 'Recipe photo'} />
    : <View style={[style, styles.fallback]}>
        {failed ? <Text style={styles.fallbackText}>Photo unavailable</Text> : <ActivityIndicator color="#875244" />}
      </View>;

  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={label ?? 'View full recipe photo'} onPress={onPress}>
      {body}
    </Pressable>
  ) : body;
}

const styles = StyleSheet.create({
  fallback: { backgroundColor: '#F2E5DE', alignItems: 'center', justifyContent: 'center' },
  fallbackText: { color: '#875244', fontSize: 12, textAlign: 'center' },
});
