// SmartList - Expo React Native starter (TypeScript)
// File: App.tsx
// Run with: expo init SmartList --template expo-template-blank-typescript
// Then replace App.tsx with this file and install dependencies:
// expo install expo-barcode-scanner @react-native-async-storage/async-storage
// npm install @react-navigation/native @react-navigation/native-stack
// expo install react-native-screens react-native-safe-area-context

import React, { useEffect, useState } from 'react';
import { SafeAreaView, View, Text, FlatList, TouchableOpacity, TextInput, Alert, StyleSheet } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BarCodeScanner } from 'expo-barcode-scanner';

// Types
type Product = {
  id: string;
  name: string;
  quantity: number;
  unit?: string;
  barcode?: string; // QR or code from NF-e
  expiry?: string; // ISO date
};

type RootStackParamList = {
  Home: undefined;
  Add: undefined;
  Scan: undefined;
  Consume: undefined;
};

const STORAGE_KEY = '@smartlist_products_v1';

// Storage helpers
async function loadProducts(): Promise<Product[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as Product[];
  } catch (e) {
    console.error('loadProducts', e);
    return [];
  }
}

async function saveProducts(list: Product[]) {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch (e) {
    console.error('saveProducts', e);
  }
}

// Utils
function uid() {
  return Math.random().toString(36).slice(2, 9);
}

// Screens
function HomeScreen({ navigation }: any) {
  const [products, setProducts] = useState<Product[]>([]);

  useEffect(() => {
    const unsub = navigation.addListener('focus', () => {
      (async () => {
        const arr = await loadProducts();
        setProducts(arr);
      })();
    });
    return unsub;
  }, [navigation]);

  const removeProduct = async (id: string) => {
    const filtered = products.filter(p => p.id !== id);
    setProducts(filtered);
    await saveProducts(filtered);
  };

  const renderItem = ({ item }: { item: Product }) => (
    <View style={styles.item}>
      <View style={{flex:1}}>
        <Text style={styles.itemTitle}>{item.name} ({item.quantity}{item.unit?` ${item.unit}`:''})</Text>
        {item.barcode ? <Text style={styles.small}>Código: {item.barcode}</Text> : null}
        {item.expiry ? <Text style={styles.small}>Validade: {item.expiry}</Text> : null}
      </View>
      <View style={{justifyContent:'center'}}>
        <TouchableOpacity onPress={() => navigation.navigate('Consume') } style={styles.btnSmall}>
          <Text style={styles.btnText}>Consumir</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => removeProduct(item.id)} style={[styles.btnSmall, {backgroundColor:'#d9534f', marginTop:8}]}> 
          <Text style={styles.btnText}>Remover</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={{flex:1}}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>SmartList — Estoque</Text>
        <View style={{flexDirection:'row'}}>
          <TouchableOpacity style={styles.button} onPress={() => navigation.navigate('Add')}>
            <Text style={styles.buttonText}>+ Adicionar</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.button, {marginLeft:8}]} onPress={() => navigation.navigate('Scan')}>
            <Text style={styles.buttonText}>Escanear NF</Text>
          </TouchableOpacity>
        </View>
      </View>

      <FlatList
        data={products}
        keyExtractor={(i) => i.id}
        renderItem={renderItem}
        ListEmptyComponent={<View style={{padding:20}}><Text>Nenhum produto cadastrado.</Text></View>}
      />
    </SafeAreaView>
  );
}

function AddScreen({ navigation }: any) {
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('un');
  const [barcode, setBarcode] = useState('');
  const [expiry, setExpiry] = useState('');

  const save = async () => {
    if (!name.trim()) { Alert.alert('Erro','Informe o nome do produto'); return; }
    const list = await loadProducts();
    const p: Product = { id: uid(), name: name.trim(), quantity: Number(quantity) || 0, unit, barcode: barcode.trim() || undefined, expiry: expiry.trim() || undefined };
    const next = [p, ...list];
    await saveProducts(next);
    navigation.goBack();
  };

  return (
    <SafeAreaView style={{flex:1, padding:16}}>
      <Text style={styles.label}>Nome</Text>
      <TextInput style={styles.input} value={name} onChangeText={setName} />

      <Text style={styles.label}>Quantidade</Text>
      <TextInput style={styles.input} value={quantity} onChangeText={setQuantity} keyboardType='numeric' />

      <Text style={styles.label}>Unidade</Text>
      <TextInput style={styles.input} value={unit} onChangeText={setUnit} />

      <Text style={styles.label}>Código (opcional)</Text>
      <TextInput style={styles.input} value={barcode} onChangeText={setBarcode} />

      <Text style={styles.label}>Validade (YYYY-MM-DD)</Text>
      <TextInput style={styles.input} value={expiry} onChangeText={setExpiry} />

      <TouchableOpacity style={styles.button} onPress={save}>
        <Text style={styles.buttonText}>Salvar</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

function ScanScreen({ navigation }: any) {
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [scanned, setScanned] = useState(false);

  useEffect(() => {
    (async () => {
      const { status } = await BarCodeScanner.requestPermissionsAsync();
      setHasPermission(status === 'granted');
    })();
  }, []);

  const handleBarCodeScanned = async ({ type, data }: { type: any; data: string }) => {
    setScanned(true);
    // data often contains the NFC/QRCode payload from NF-e; for demo, we treat data as JSON or plain text
    // Attempt to parse JSON with items; otherwise, create a simple product from parsed data
    try {
      // Example: data might be JSON string with items: [{name, qty}]
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed.items)) {
        const existing = await loadProducts();
        const newProducts = parsed.items.map((it:any) => ({ id: uid(), name: it.name, quantity: Number(it.quantity)||1, unit: it.unit||'un', barcode: it.barcode||undefined }));
        const merged = [...newProducts, ...existing];
        await saveProducts(merged);
        Alert.alert('Sucesso', `Importados ${newProducts.length} itens da nota.` , [{text:'Ok', onPress: () => navigation.goBack()}]);
        return;
      }
    } catch(e) {
      // not JSON - fallback
    }

    // Fallback: create a single product with code
    const existing = await loadProducts();
    const p: Product = { id: uid(), name: `Item NF ${new Date().toLocaleString()}`, quantity: 1, barcode: data };
    const merged = [p, ...existing];
    await saveProducts(merged);
    Alert.alert('Importado', 'Item básico criado a partir do QR/Código', [{text:'Ok', onPress: () => navigation.goBack()}]);
  };

  if (hasPermission === null) {
    return <View style={{flex:1, justifyContent:'center', alignItems:'center'}}><Text>Solicitando permissão de câmera...</Text></View>;
  }
  if (hasPermission === false) {
    return <View style={{flex:1, justifyContent:'center', alignItems:'center'}}><Text>Permissão de câmera negada.</Text></View>;
  }

  return (
    <SafeAreaView style={{flex:1}}>
      <View style={{flex:1}}>
        <BarCodeScanner
          onBarCodeScanned={scanned ? undefined : handleBarCodeScanned}
          style={{flex:1}}
        />
        {scanned && (
          <View style={{padding:16}}>
            <TouchableOpacity onPress={() => setScanned(false)} style={styles.button}><Text style={styles.buttonText}>Escanear novamente</Text></TouchableOpacity>
            <TouchableOpacity onPress={() => navigation.goBack()} style={[styles.button,{marginTop:8}]}><Text style={styles.buttonText}>Voltar</Text></TouchableOpacity>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

function ConsumeScreen() {
  const [products, setProducts] = useState<Product[]>([]);

  useEffect(() => { (async ()=>{ setProducts(await loadProducts()); })(); }, []);

  const consume = async (id: string) => {
    const list = products.map(p => p.id === id ? {...p, quantity: Math.max(0, p.quantity - 1)} : p);
    setProducts(list);
    await saveProducts(list);
  };

  return (
    <SafeAreaView style={{flex:1}}>
      <View style={{padding:16}}>
        <Text style={{fontSize:18, fontWeight:'700', marginBottom:12}}>Registrar consumo</Text>
        <FlatList data={products} keyExtractor={i=>i.id} renderItem={({item}) => (
          <View style={styles.item}>
            <View style={{flex:1}}>
              <Text style={styles.itemTitle}>{item.name} ({item.quantity})</Text>
            </View>
            <TouchableOpacity onPress={() => consume(item.id)} style={styles.btnSmall}><Text style={styles.btnText}>-1</Text></TouchableOpacity>
          </View>
        )} ListEmptyComponent={<Text>Nenhum produto</Text>} />
      </View>
    </SafeAreaView>
  );
}

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function App() {
  return (
    <NavigationContainer>
      <Stack.Navigator>
        <Stack.Screen name="Home" component={HomeScreen} options={{headerShown:false}} />
        <Stack.Screen name="Add" component={AddScreen} options={{title:'Adicionar Produto'}} />
        <Stack.Screen name="Scan" component={ScanScreen} options={{title:'Escanear Nota/QR'}} />
        <Stack.Screen name="Consume" component={ConsumeScreen} options={{title:'Consumo Diário'}} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

// Basic styles
const styles = StyleSheet.create({
  header:{padding:16, flexDirection:'row', justifyContent:'space-between', alignItems:'center', borderBottomWidth:1, borderColor:'#eee'},
  headerTitle:{fontSize:20, fontWeight:'700'},
  button:{backgroundColor:'#2b8cff', paddingVertical:10, paddingHorizontal:12, borderRadius:8},
  buttonText:{color:'#fff', fontWeight:'700'},
  input:{borderWidth:1, borderColor:'#ddd', padding:10, borderRadius:6, marginBottom:12},
  label:{fontWeight:'600', marginBottom:6},
  item:{flexDirection:'row', padding:12, borderBottomWidth:1, borderColor:'#f0f0f0'},
  itemTitle:{fontWeight:'700'},
  small:{fontSize:12, color:'#666'},
  btnSmall:{backgroundColor:'#28a745', padding:8, borderRadius:6},
  btnText:{color:'#fff', fontWeight:'700'}
});
