import { Btn, Card, Empty, Photo, Row, Segmented, Txt, brand, white } from '@zk/mobile-ui';
import { formatRupees } from '@zk/shared';
import { Plus, ShoppingBag } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { countOf, putInBasket, useBasket } from '../src/basket';
import { loadProducts, type Product } from '../src/client';
import { Screen, useGo, useLoad, useWords } from '../src/ui';

type Group = 'ALL' | 'MILK' | 'YOGURT' | 'BUTTER_GHEE' | 'OTHER';

function groupOf(product: Product): Group {
  return product.category === 'MILK' || product.category === 'YOGURT' || product.category === 'BUTTER_GHEE' ? product.category : 'OTHER';
}

export default function ShopScreen() {
  const { w } = useWords();
  const go = useGo();
  const basket = useBasket();
  const [group, setGroup] = useState<Group>('ALL');
  const { data, error, offline } = useLoad('products', loadProducts);
  const count = countOf(basket);
  const groups: { value: Group; label: string }[] = [
    { value: 'ALL', label: w('cust.common.all') },
    { value: 'MILK', label: w('cust.shop.milk') },
    { value: 'YOGURT', label: w('cust.shop.yogurt') },
    { value: 'BUTTER_GHEE', label: w('cust.shop.butter') },
  ];
  if (data?.some((item) => groupOf(item) === 'OTHER')) {
    groups.push({ value: 'OTHER', label: w('cust.shop.other') });
  }
  const shown = (data ?? []).filter((item) => group === 'ALL' || groupOf(item) === group);
  return (
    <Screen
      tab="plans"
      title={w('cust.shop.title')}
      error={error}
      loading={!data}
      offline={offline}
      footer={count > 0 && !offline ? <Btn icon={ShoppingBag} label={w('cust.shop.basket', { count })} onPress={() => go('/order/new')} /> : null}
    >
      <Segmented options={groups} value={group} onChange={setGroup} />
      {shown.length === 0 ? <Empty icon={ShoppingBag} title={w('cust.shop.empty')} /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {shown.map((item) => {
          const name = `${item.name} ${item.unit}`;
          const qty = basket[item.id] ?? 0;
          return (
            <Card key={item.id} style={{ flexBasis: '47%', flexGrow: 1, maxWidth: '49%', padding: 10 }}>
              <Photo uri={item.imageUrl} label={name} />
              <Txt v="label" lines={2}>{name}</Txt>
              <Row>
                <View style={{ flex: 1 }}>
                  <Txt v="small">{formatRupees(item.price)}</Txt>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${w('cust.order.add')} ${name}`}
                  hitSlop={8}
                  disabled={offline !== null}
                  onPress={() => putInBasket(item.id, qty + 1)}
                  style={{ minWidth: 32, height: 32, paddingHorizontal: 6, borderRadius: 8, backgroundColor: brand, alignItems: 'center', justifyContent: 'center', opacity: offline ? 0.5 : 1 }}
                >
                  {qty > 0 ? <Txt v="strong" color={white}>{String(qty)}</Txt> : <Plus size={16} color={white} strokeWidth={2.5} />}
                </Pressable>
              </Row>
            </Card>
          );
        })}
      </View>
    </Screen>
  );
}
