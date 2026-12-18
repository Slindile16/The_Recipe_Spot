import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { PublishedRecipe } from './PublishRecipeForm';
import RecipePhoto from './RecipePhoto';

type Props = {
  recipes: PublishedRecipe[];
  myRecipes: PublishedRecipe[];
  savedIds: number[];
  bookmarkStatus?: string;
  onImport?: () => void;
  onRetry?: () => void;
  onOpen: (recipe: PublishedRecipe) => void;
  onUnsave: (id: number) => void;
  onViewPhoto: (uri: string) => void;
  onClose: () => void;
};

export default function MyCookbook({ recipes, myRecipes, savedIds, bookmarkStatus, onImport, onRetry, onOpen, onUnsave, onViewPhoto, onClose }: Props) {
  const [section, setSection] = useState<'saved' | 'mine'>('saved');
  const savedRecipes = recipes.filter(recipe => savedIds.includes(recipe.id));
  const current = section === 'saved' ? savedRecipes : myRecipes;

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={styles.page}>
        <Pressable accessibilityRole="button" onPress={onClose} style={styles.back}>
          <Text style={styles.backText}>‹ Back to recipes</Text>
        </Pressable>
        <Text style={styles.eyebrow}>YOUR KITCHEN COLLECTION</Text>
        <Text style={styles.heading}>My Cookbook 📖</Text>
        <Text style={styles.description}>Keep favourite recipes close and revisit your own creations.</Text>

        <View style={styles.tabs}>
          <Pressable accessibilityRole="button" onPress={() => setSection('saved')} style={[styles.tab, section === 'saved' && styles.activeTab]}>
            <Text style={[styles.tabText, section === 'saved' && styles.activeTabText]}>Saved ({savedRecipes.length})</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => setSection('mine')} style={[styles.tab, section === 'mine' && styles.activeTab]}>
            <Text style={[styles.tabText, section === 'mine' && styles.activeTabText]}>My recipes ({myRecipes.length})</Text>
          </Pressable>
        </View>

        {section === 'saved' && !!bookmarkStatus && <Text accessibilityLiveRegion="polite" style={styles.description}>{bookmarkStatus}</Text>}
        {section === 'saved' && onRetry && (
          <Pressable accessibilityRole="button" style={styles.back} onPress={onRetry}>
            <Text style={styles.backText}>Retry sync</Text>
          </Pressable>
        )}
        {section === 'saved' && onImport && (
          <Pressable accessibilityRole="button" style={styles.back} onPress={onImport}>
            <Text style={styles.backText}>Import saved recipes from this device</Text>
          </Pressable>
        )}
        {current.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyEmoji}>{section === 'saved' ? '♡' : '🍲'}</Text>
            <Text style={styles.emptyTitle}>{section === 'saved' ? 'Your cookbook is waiting' : 'Your kitchen stories start here'}</Text>
            <Text style={styles.emptySubtitle}>{section === 'saved' ? 'Tap the heart on any recipe to save it here.' : 'Recipes you publish from your account and earlier recipes on this device will show up here.'}</Text>
          </View>
        ) : current.map(recipe => (
          <View style={styles.recipeRow} key={recipe.id}>
            <View style={styles.recipeLink}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={recipe.photoUri ? 'View full photo of ' + recipe.name : 'Open ' + recipe.name}
                onPress={() => recipe.photoUri ? onViewPhoto(recipe.photoUri) : onOpen(recipe)}
              >
                <View style={[styles.thumb, {backgroundColor: recipe.color}]}>
                  {recipe.photoUri
                    ? <RecipePhoto uri={recipe.photoUri} style={styles.photo} />
                    : <Text style={styles.thumbEmoji}>{recipe.emoji}</Text>}
                </View>
              </Pressable>
              <Pressable onPress={() => onOpen(recipe)} accessibilityRole="button" style={styles.recipeInfo}>
                <Text style={styles.recipeName} numberOfLines={2}>{recipe.name}</Text>
                <Text style={styles.author}>by {recipe.author}</Text>
                <Text style={styles.time}>⏱ {recipe.minutes} min</Text>
              </Pressable>
            </View>
            {section === 'saved' && (
              <Pressable accessibilityRole="button" accessibilityLabel={'Remove ' + recipe.name + ' from saved recipes'} onPress={() => onUnsave(recipe.id)} style={styles.remove}>
                <Text style={styles.removeText}>♥</Text>
              </Pressable>
            )}
          </View>
        ))}

        <Text style={styles.note}>Saved community recipes sync with your account when signed in. Earlier device-only recipes stay on this device. Use “Import saved recipes from this device” when offered to add older bookmarks to your account.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root:{flex:1,backgroundColor:'#FFF9F5'},
  page:{padding:20,paddingBottom:60},
  back:{marginBottom:25},
  backText:{color:'#875244',fontWeight:'700',fontSize:15},
  eyebrow:{fontWeight:'800',color:'#875244',fontSize:11,letterSpacing:1,marginBottom:8},
  heading:{fontWeight:'800',fontSize:29,color:'#372A25',marginBottom:9},
  description:{color:'#8C7870',fontSize:14,lineHeight:21,marginBottom:23},
  tabs:{flexDirection:'row',gap:10,marginBottom:23},
  tab:{flex:1,alignItems:'center',backgroundColor:'#F1E7E0',padding:14,borderRadius:14},
  activeTab:{backgroundColor:'#875244'},
  tabText:{fontSize:13,fontWeight:'800',color:'#765D51'},
  activeTabText:{color:'white'},
  empty:{backgroundColor:'#FFFFFF',borderWidth:1,borderColor:'#EDE1DA',borderRadius:20,padding:26,alignItems:'center',marginBottom:20},
  emptyEmoji:{fontSize:42,color:'#875244',marginBottom:12},
  emptyTitle:{color:'#372A25',fontSize:17,fontWeight:'800',textAlign:'center',marginBottom:8},
  emptySubtitle:{color:'#8C7870',fontSize:13,textAlign:'center',lineHeight:20},
  recipeRow:{flexDirection:'row',alignItems:'center',backgroundColor:'#FFFFFF',borderColor:'#EDE1DA',borderWidth:1,borderRadius:15,marginBottom:12,padding:10},
  recipeLink:{flex:1,flexDirection:'row',alignItems:'center'},
  thumb:{width:88,height:85,borderRadius:11,overflow:'hidden',alignItems:'center',justifyContent:'center'},
  photo:{width:'100%',height:'100%'},
  thumbEmoji:{fontSize:42},
  recipeInfo:{flex:1,paddingHorizontal:12},
  recipeName:{color:'#372A25',fontSize:15,fontWeight:'800'},
  author:{color:'#8C7870',fontSize:12,marginTop:5},
  time:{color:'#875244',fontSize:12,fontWeight:'700',marginTop:7},
  remove:{paddingHorizontal:10,paddingVertical:15},
  removeText:{fontSize:25,color:'#875244'},
  note:{fontSize:11,color:'#8C7870',lineHeight:17,marginTop:15},
});
