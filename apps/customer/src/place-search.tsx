import { Input, Txt, brand, line, white } from '@zk/mobile-ui';
import { MapPin, Search } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { placeSpot, searchPlaces, type PlaceHit, type PlaceSpot } from './client';
import { useWords } from './ui';

function newSession(): string {
  const random = () => Math.random().toString(16).slice(2, 10);
  return `${random()}-${random()}-${random()}-${Date.now().toString(16)}`;
}

/** Search box above the pin map. Picking a place moves the map there; the pin can still be dragged to the gate. */
export function PlaceSearch({ near, onPlace }: { near: { lat: number; lng: number }; onPlace: (place: PlaceSpot & { title: string }) => void }) {
  const { w } = useWords();
  const [text, setText] = useState('');
  const [hits, setHits] = useState<PlaceHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const session = useRef(newSession());
  const nearRef = useRef(near);
  nearRef.current = near;
  const asked = useRef(0);

  useEffect(() => {
    const query = text.trim();
    const turn = ++asked.current;
    if (query.length < 2) {
      setHits([]);
      setLoading(false);
      setSearched(false);
      return;
    }
    setLoading(true);
    const timer = setTimeout(() => {
      searchPlaces(query, session.current, nearRef.current)
        .catch(() => [] as PlaceHit[])
        .then((rows) => {
          if (turn === asked.current) {
            setHits(rows);
            setLoading(false);
            setSearched(true);
          }
        });
    }, 300);
    return () => clearTimeout(timer);
  }, [text]);

  const pick = (hit: PlaceHit) => {
    const token = session.current;
    session.current = newSession();
    setText('');
    setHits([]);
    setSearched(false);
    placeSpot(hit.id, token)
      .then((spot) => onPlace({ ...spot, title: hit.title }))
      .catch(() => setSearched(true));
  };

  return (
    <View style={{ gap: 6 }}>
      <Input
        label={w('cust.address.search')}
        value={text}
        onChangeText={setText}
        placeholder={w('cust.address.searchHint')}
        maxLength={120}
        right={loading ? <ActivityIndicator size="small" color={brand} /> : <Search size={18} color={brand} />}
      />
      {hits.length > 0 ? (
        <View style={{ borderWidth: 1, borderColor: line, borderRadius: 14, backgroundColor: white, overflow: 'hidden' }}>
          {hits.map((hit, index) => (
            <Pressable
              key={hit.id}
              accessibilityRole="button"
              accessibilityLabel={[hit.title, hit.detail].filter(Boolean).join(', ')}
              onPress={() => pick(hit)}
              style={({ pressed }) => ({ flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingHorizontal: 14, paddingVertical: 11, borderTopWidth: index === 0 ? 0 : 1, borderTopColor: line, backgroundColor: pressed ? '#EAF5EE' : white })}
            >
              <MapPin size={18} color={brand} style={{ marginTop: 1 }} />
              <View style={{ flex: 1 }}>
                <Txt v="label" lines={1}>{hit.title}</Txt>
                {hit.detail ? <Txt v="caption" lines={1}>{hit.detail}</Txt> : null}
              </View>
            </Pressable>
          ))}
        </View>
      ) : searched && !loading ? (
        <Txt v="caption">{w('cust.address.searchNone')}</Txt>
      ) : null}
    </View>
  );
}
