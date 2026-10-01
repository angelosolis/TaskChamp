import React from 'react';
import { Image, StyleSheet, View, StyleProp, ViewStyle } from 'react-native';

// The same artwork the launcher icon is built from, so the splash, the home
// screen and the sign-in screen all show one mark.
const LOGO = require('../../assets/icon.png');

interface Props {
  size?: number;
  style?: StyleProp<ViewStyle>;
}

export default function AppLogo({ size = 88, style }: Props) {
  // Android clips a borderRadius on an elevated Image, so the rounding lives on
  // the wrapper and the shadow sits under it.
  const radius = size * 0.23;
  return (
    <View
      style={[
        styles.shadow,
        { width: size, height: size, borderRadius: radius },
        style,
      ]}
    >
      <Image
        source={LOGO}
        style={{ width: size, height: size, borderRadius: radius }}
        resizeMode="cover"
        accessible
        accessibilityRole="image"
        accessibilityLabel="TaskChamp logo"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: {
    overflow: 'hidden',
    backgroundColor: '#6B59D9',
    elevation: 6,
    shadowColor: '#4C3BA6',
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
});
