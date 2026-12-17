import { encode } from '@here/flexpolyline';
import { HereNavigationProvider } from './here-navigation.provider';

const origin = { lat: 10.77, lng: 106.7 }, destination = { lat: 10.78, lng: 106.7 };
function section(points: number[][], spans: unknown) {
  return { language: 'vi', transport: { mode: 'scooter' }, summary: { length: 120, duration: 30 },
    polyline: encode({ polyline: points, precision: 5 }), actions: [{ offset: 0, action: 'depart', instruction: 'Đi thẳng' }], spans };
}

test('converts m/s, retains unknown intervals and joins matching limits at section boundaries', async () => {
  const transport = jest.fn(async (url: string | URL | Request) => {
    expect(new URL(String(url)).searchParams.get('spans')).toBe('maxSpeed');
    return Response.json({ routes: [{ sections: [
      section([[10.77, 106.7], [10.771, 106.7], [10.772, 106.7], [10.773, 106.7]],
        [{ offset: 0, maxSpeed: 8.333333 }, { offset: 1, maxSpeed: 'unlimited' }, { offset: 2, maxSpeed: 11.111111 }]),
      section([[10.773, 106.7], [10.774, 106.7], [10.775, 106.7]],
        [{ offset: 0, maxSpeed: 11.111111 }, { offset: 1, maxSpeed: null }]),
    ] }] });
  });
  const plan = await new HereNavigationProvider('test', transport).routes('scooter', origin, destination);
  expect(plan.routes[0].here_speed_limits).toEqual([
    { from_offset: 0, to_offset: 1, kmh: 30 }, { from_offset: 2, to_offset: 4, kmh: 40 },
  ]);
  expect(transport).toHaveBeenCalledTimes(1);
});

test('leaves routing usable with a malformed speed span or no span', async () => {
  const transport = async () => Response.json({ routes: [{ sections: [
    section([[10.77, 106.7], [10.78, 106.7]], [{ offset: 1, maxSpeed: 10 }, { offset: 0, maxSpeed: 20 }]),
  ] }] });
  const plan = await new HereNavigationProvider('test', transport).routes('scooter', origin, destination);
  expect(plan.routes[0]).toMatchObject({ steps: [{ offset: 0, instruction: 'Đi thẳng' }] });
  expect(plan.routes[0]).not.toHaveProperty('here_speed_limits');
});
