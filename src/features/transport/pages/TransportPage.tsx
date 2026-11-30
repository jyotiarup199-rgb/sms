import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bus, Plus, Route as RouteIcon } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { isSupabaseConfigured, supabase } from '../../../lib/supabase'

const vehicleSchema = z.object({
  registration_number: z.string().trim().min(1).max(30),
  vehicle_type: z.string().trim().max(50),
  seating_capacity: z.preprocess((value) => value === '' || value === undefined ? undefined : value, z.coerce.number().int().positive().optional()),
  driver_id: z.union([z.literal(''), z.uuid()]),
  insurance_expiry: z.union([z.literal(''), z.iso.date()]),
  fitness_expiry: z.union([z.literal(''), z.iso.date()]),
  permit_expiry: z.union([z.literal(''), z.iso.date()]),
})
const routeSchema = z.object({
  name: z.string().trim().min(1).max(100),
  vehicle_id: z.union([z.literal(''), z.uuid()]),
  fee: z.coerce.number().nonnegative(),
  pickup_time: z.union([z.literal(''), z.iso.time({ precision: -1 })]),
  drop_time: z.union([z.literal(''), z.iso.time({ precision: -1 })]),
})
const assignmentSchema = z.object({
  student_id: z.uuid(),
  route_id: z.uuid(),
  pickup_stop: z.string().trim().max(100),
  drop_stop: z.string().trim().max(100),
})
const driverSchema = z.object({ full_name: z.string().trim().min(1).max(100), phone: z.string().trim().max(30), licence_number: z.string().trim().min(1).max(50), licence_expiry: z.union([z.literal(''), z.iso.date()]) })
const stopSchema = z.object({ route_id: z.uuid(), stop_name: z.string().trim().min(1).max(100), stop_order: z.coerce.number().int().positive(), pickup_time: z.union([z.literal(''), z.iso.time({ precision: -1 })]), drop_time: z.union([z.literal(''), z.iso.time({ precision: -1 })]) })
type Vehicle = { id: string; registration_number: string; vehicle_type: string | null; seating_capacity: number | null; active: boolean; driver_id: string | null; insurance_expiry: string | null; fitness_expiry: string | null; permit_expiry: string | null }
type Route = { id: string; name: string; vehicle_id: string | null; fee: number; pickup_time: string | null; drop_time: string | null }
type Driver = { id: string; full_name: string; phone: string | null; licence_number: string; licence_expiry: string | null; active: boolean }
type RouteStop = { id: string; route_id: string; stop_name: string; stop_order: number; pickup_time: string | null; drop_time: string | null }
type Student = { id: string; student_code: string; display_name: string; class_id: string; class_name: string | null; section_id: string | null; section_name: string | null }
type Assignment = { id: string; student_id: string; route_id: string; pickup_stop: string | null; drop_stop: string | null; active: boolean }

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 })

export function TransportPage() {
  const queryClient = useQueryClient()
  const vehicleForm = useForm({ resolver: zodResolver(vehicleSchema), defaultValues: { registration_number: '', vehicle_type: '', seating_capacity: '', driver_id: '', insurance_expiry: '', fitness_expiry: '', permit_expiry: '' } })
  const routeForm = useForm({ resolver: zodResolver(routeSchema), defaultValues: { name: '', vehicle_id: '', fee: 0, pickup_time: '', drop_time: '' } })
  const assignmentForm = useForm({ resolver: zodResolver(assignmentSchema), defaultValues: { student_id: '', route_id: '', pickup_stop: '', drop_stop: '' } })
  const driverForm = useForm({ resolver: zodResolver(driverSchema), defaultValues: { full_name: '', phone: '', licence_number: '', licence_expiry: '' } })
  const stopForm = useForm({ resolver: zodResolver(stopSchema), defaultValues: { route_id: '', stop_name: '', stop_order: 1, pickup_time: '', drop_time: '' } })

  const vehiclesQuery = useQuery({
    queryKey: ['transport-vehicles'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('vehicles').select('id,registration_number,vehicle_type,seating_capacity,active,driver_id,insurance_expiry,fitness_expiry,permit_expiry').order('registration_number')
      if (error) throw error
      return data as Vehicle[]
    },
  })
  const routesQuery = useQuery({
    queryKey: ['transport-routes'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('transport_routes').select('id,name,vehicle_id,fee,pickup_time,drop_time').order('name')
      if (error) throw error
      return data as Route[]
    },
  })
  const driversQuery = useQuery({
    queryKey: ['transport-drivers'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('transport_drivers').select('id,full_name,phone,licence_number,licence_expiry,active').order('full_name')
      if (error) throw error
      return data as Driver[]
    },
  })
  const stopsQuery = useQuery({
    queryKey: ['transport-stops'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('transport_route_stops').select('id,route_id,stop_name,stop_order,pickup_time,drop_time').order('stop_order')
      if (error) throw error
      return data as RouteStop[]
    },
  })
  const studentsQuery = useQuery({
    queryKey: ['module-students', 'transport'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.rpc('list_module_students', { p_module: 'transport' })
      if (error) throw error
      return data as Student[]
    },
  })
  const assignmentsQuery = useQuery({
    queryKey: ['transport-assignments'],
    enabled: isSupabaseConfigured,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { data, error } = await supabase.from('student_transport_assignments')
        .select('id,student_id,route_id,pickup_stop,drop_stop,active').order('active', { ascending: false }).limit(1000)
      if (error) throw error
      return data as Assignment[]
    },
  })

  const createVehicle = useMutation({
    mutationFn: async (value: z.infer<typeof vehicleSchema>) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.from('vehicles').insert({
        ...value,
        vehicle_type: value.vehicle_type || null,
        seating_capacity: value.seating_capacity ?? null,
        driver_id: value.driver_id || null,
        insurance_expiry: value.insurance_expiry || null,
        fitness_expiry: value.fitness_expiry || null,
        permit_expiry: value.permit_expiry || null,
      })
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['transport-vehicles'] }); vehicleForm.reset(); toast.success('Vehicle added') },
    onError: (error) => toast.error(error.message),
  })
  const toggleVehicle = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.from('vehicles').update({ active }).eq('id', id)
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['transport-vehicles'] }); toast.success('Vehicle status updated') },
    onError: (error) => toast.error(error.message),
  })
  const createRoute = useMutation({
    mutationFn: async (value: z.infer<typeof routeSchema>) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.from('transport_routes').insert({
        name: value.name, vehicle_id: value.vehicle_id || null, fee: value.fee,
        pickup_time: value.pickup_time || null, drop_time: value.drop_time || null,
      })
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['transport-routes'] }); routeForm.reset(); toast.success('Route created') },
    onError: (error) => toast.error(error.message),
  })
  const createDriver = useMutation({
    mutationFn: async (value: z.infer<typeof driverSchema>) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.from('transport_drivers').insert({
        ...value, phone: value.phone || null, licence_expiry: value.licence_expiry || null,
      })
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['transport-drivers'] }); driverForm.reset(); toast.success('Driver added') },
    onError: (error) => toast.error(error.message),
  })
  const createStop = useMutation({
    mutationFn: async (value: z.infer<typeof stopSchema>) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.from('transport_route_stops').insert({
        ...value, pickup_time: value.pickup_time || null, drop_time: value.drop_time || null,
      })
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['transport-stops'] }); stopForm.reset({ route_id: '', stop_name: '', stop_order: 1, pickup_time: '', drop_time: '' }); toast.success('Route stop added') },
    onError: (error) => toast.error(error.message),
  })
  const assignRoute = useMutation({
    mutationFn: async (value: z.infer<typeof assignmentSchema>) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.rpc('assign_student_transport_route', {
        p_student_id: value.student_id,
        p_route_id: value.route_id,
        p_pickup_stop: value.pickup_stop || null,
        p_drop_stop: value.drop_stop || null,
      })
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['transport-assignments'] }); assignmentForm.reset(); toast.success('Student route assigned') },
    onError: (error) => toast.error(error.message),
  })
  const toggleAssignment = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      if (!supabase) throw new Error('Supabase is not configured')
      const { error } = await supabase.from('student_transport_assignments').update({ active }).eq('id', id)
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['transport-assignments'] }); toast.success('Assignment status updated') },
    onError: (error) => toast.error(error.message),
  })

  const vehicleById = new Map((vehiclesQuery.data ?? []).map((vehicle) => [vehicle.id, vehicle]))
  const driverById = new Map((driversQuery.data ?? []).map((driver) => [driver.id, driver]))
  const routeById = new Map((routesQuery.data ?? []).map((route) => [route.id, route]))
  const studentById = new Map((studentsQuery.data ?? []).map((student) => [student.id, student]))

  return (
    <div>
      <header><h1 className="text-2xl font-bold">Transport</h1><p className="mt-1 text-sm text-slate-500">Manage the vehicle fleet, routes, fees, and student allocations.</p></header>
      {!isSupabaseConfigured && <Empty text="Connect Supabase to manage transport." />}
      <section className="mt-6 grid gap-4 sm:grid-cols-3"><Summary label="Vehicles" value={String(vehiclesQuery.data?.length ?? 0)} /><Summary label="Routes" value={String(routesQuery.data?.length ?? 0)} /><Summary label="Active student routes" value={String((assignmentsQuery.data ?? []).filter((row) => row.active).length)} /></section>
      <section className="mt-5 grid gap-5 xl:grid-cols-3">
        <form onSubmit={vehicleForm.handleSubmit((value) => createVehicle.mutate(value))} className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold">Add vehicle</h2><div className="mt-4 space-y-3"><Field label="Registration number"><input {...vehicleForm.register('registration_number')} className="form-input" placeholder="AS 01 AB 1234" /></Field><Field label="Vehicle type"><input {...vehicleForm.register('vehicle_type')} className="form-input" placeholder="School bus" /></Field><Field label="Seating capacity"><input {...vehicleForm.register('seating_capacity')} type="number" min="1" className="form-input" /></Field><label className="block text-sm font-medium">Driver<select {...vehicleForm.register('driver_id')} className="form-input"><option value="">Unassigned</option>{driversQuery.data?.filter((driver) => driver.active).map((driver) => <option key={driver.id} value={driver.id}>{driver.full_name}</option>)}</select></label><Field label="Insurance expiry"><input {...vehicleForm.register('insurance_expiry')} type="date" className="form-input" /></Field><Field label="Fitness expiry"><input {...vehicleForm.register('fitness_expiry')} type="date" className="form-input" /></Field><Field label="Permit expiry"><input {...vehicleForm.register('permit_expiry')} type="date" className="form-input" /></Field></div><Submit pending={createVehicle.isPending} text="Add vehicle" />
        </form>
        <form onSubmit={driverForm.handleSubmit((value) => createDriver.mutate(value))} className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Add driver</h2><div className="mt-4 space-y-3"><Field label="Full name"><input {...driverForm.register('full_name')} className="form-input" /></Field><Field label="Phone"><input {...driverForm.register('phone')} type="tel" className="form-input" /></Field><Field label="Licence number"><input {...driverForm.register('licence_number')} className="form-input" /></Field><Field label="Licence expiry"><input {...driverForm.register('licence_expiry')} type="date" className="form-input" /></Field></div><Submit pending={createDriver.isPending} text="Save driver" /></form>
        <form onSubmit={routeForm.handleSubmit((value) => createRoute.mutate(value))} className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Create route</h2><div className="mt-4 space-y-3"><Field label="Route name"><input {...routeForm.register('name')} className="form-input" placeholder="North route" /></Field><label className="block text-sm font-medium">Vehicle<select {...routeForm.register('vehicle_id')} className="form-input"><option value="">Unassigned</option>{vehiclesQuery.data?.filter((row) => row.active).map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.registration_number}</option>)}</select></label><Field label="Monthly fee (INR)"><input {...routeForm.register('fee')} type="number" min="0" step="0.01" className="form-input" /></Field><Field label="Pickup time"><input {...routeForm.register('pickup_time')} type="time" className="form-input" /></Field><Field label="Drop time"><input {...routeForm.register('drop_time')} type="time" className="form-input" /></Field></div><Submit pending={createRoute.isPending} text="Create route" /></form>
        <form onSubmit={assignmentForm.handleSubmit((value) => assignRoute.mutate(value))} className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Assign student</h2><div className="mt-4 space-y-3"><label className="block text-sm font-medium">Student<select {...assignmentForm.register('student_id')} className="form-input"><option value="">Select student</option>{studentsQuery.data?.map((student) => <option key={student.id} value={student.id}>{student.display_name} · {student.student_code}</option>)}</select></label><label className="block text-sm font-medium">Route<select {...assignmentForm.register('route_id')} className="form-input"><option value="">Select route</option>{routesQuery.data?.map((route) => <option key={route.id} value={route.id}>{route.name} · {money.format(Number(route.fee))}</option>)}</select></label><Field label="Pickup stop"><input {...assignmentForm.register('pickup_stop')} className="form-input" /></Field><Field label="Drop stop"><input {...assignmentForm.register('drop_stop')} className="form-input" /></Field></div><Submit pending={assignRoute.isPending} text="Assign route" /></form>
        <form onSubmit={stopForm.handleSubmit((value) => createStop.mutate(value))} className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Add route stop</h2><div className="mt-4 space-y-3"><label className="block text-sm font-medium">Route<select {...stopForm.register('route_id')} className="form-input"><option value="">Select route</option>{routesQuery.data?.map((route) => <option key={route.id} value={route.id}>{route.name}</option>)}</select></label><Field label="Stop name"><input {...stopForm.register('stop_name')} className="form-input" /></Field><Field label="Stop order"><input {...stopForm.register('stop_order')} type="number" min="1" className="form-input" /></Field><Field label="Pickup time"><input {...stopForm.register('pickup_time')} type="time" className="form-input" /></Field><Field label="Drop time"><input {...stopForm.register('drop_time')} type="time" className="form-input" /></Field></div><Submit pending={createStop.isPending} text="Add stop" /></form>
      </section>
      <section className="mt-5 grid gap-5 xl:grid-cols-2">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white"><h2 className="p-5 font-bold">Fleet</h2>{vehiclesQuery.error ? <ErrorPanel message={vehiclesQuery.error.message} /> : !vehiclesQuery.data?.length ? <Empty text="No vehicles registered." /> : vehiclesQuery.data.map((vehicle) => <div key={vehicle.id} className="flex items-center justify-between border-t border-slate-100 p-4"><div className="flex items-center gap-3"><Bus className="text-blue-700" size={18} /><div><p className="font-semibold">{vehicle.registration_number}</p><p className="text-xs text-slate-500">{vehicle.vehicle_type || 'Vehicle'} · {vehicle.seating_capacity ?? 'Capacity not set'} seats · {driverById.get(vehicle.driver_id ?? '')?.full_name ?? 'No driver'}</p><p className="text-xs text-slate-400">Insurance {vehicle.insurance_expiry || '—'} · Fitness {vehicle.fitness_expiry || '—'} · Permit {vehicle.permit_expiry || '—'}</p></div></div><button onClick={() => toggleVehicle.mutate({ id: vehicle.id, active: !vehicle.active })} className={`rounded-full px-3 py-1 text-xs ${vehicle.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{vehicle.active ? 'Active' : 'Inactive'} · toggle</button></div>)}</div>
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white"><h2 className="p-5 font-bold">Routes</h2>{routesQuery.error ? <ErrorPanel message={routesQuery.error.message} /> : !routesQuery.data?.length ? <Empty text="No routes configured." /> : routesQuery.data.map((route) => <div key={route.id} className="flex items-center justify-between gap-3 border-t border-slate-100 p-4"><div className="flex items-center gap-3"><RouteIcon className="text-teal-700" size={18} /><div><p className="font-semibold">{route.name}</p><p className="text-xs text-slate-500">{vehicleById.get(route.vehicle_id ?? '')?.registration_number ?? 'No vehicle assigned'} · {route.pickup_time?.slice(0, 5) || '—'} – {route.drop_time?.slice(0, 5) || '—'}</p><p className="text-xs text-slate-400">{stopsQuery.data?.filter((stop) => stop.route_id === route.id).length ?? 0} stops</p></div></div><span className="text-sm font-semibold">{money.format(Number(route.fee))}</span></div>)}</div>
      </section>
      <section className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-white"><h2 className="p-5 font-bold">Route stops</h2>{stopsQuery.error ? <ErrorPanel message={stopsQuery.error.message} /> : !stopsQuery.data?.length ? <Empty text="No route stops configured." /> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-slate-500"><tr><th className="px-4 py-3">Route</th><th className="px-4 py-3">Order</th><th className="px-4 py-3">Stop</th><th className="px-4 py-3">Pickup / drop</th></tr></thead><tbody>{stopsQuery.data.map((stop) => <tr key={stop.id} className="border-t border-slate-100"><td className="px-4 py-3">{routeById.get(stop.route_id)?.name ?? 'Unknown route'}</td><td className="px-4 py-3">{stop.stop_order}</td><td className="px-4 py-3">{stop.stop_name}</td><td className="px-4 py-3">{stop.pickup_time?.slice(0, 5) || '—'} / {stop.drop_time?.slice(0, 5) || '—'}</td></tr>)}</tbody></table></div>}</section>
      <section className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-white"><h2 className="p-5 font-bold">Student assignments</h2>{assignmentsQuery.error ? <ErrorPanel message={assignmentsQuery.error.message} /> : !assignmentsQuery.data?.length ? <Empty text="No student assignments yet." /> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-slate-500"><tr><th className="px-4 py-3">Student</th><th className="px-4 py-3">Route / fee</th><th className="px-4 py-3">Stops</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Action</th></tr></thead><tbody>{assignmentsQuery.data.map((assignment) => { const student = studentById.get(assignment.student_id); const route = routeById.get(assignment.route_id); return <tr key={assignment.id} className="border-t border-slate-100"><td className="px-4 py-3"><p className="font-medium">{student?.display_name ?? assignment.student_id}</p><p className="text-xs text-slate-500">{student?.student_code ?? ''} {student?.class_name ? `· ${student.class_name}` : ''}</p></td><td className="px-4 py-3">{route?.name ?? assignment.route_id}<p className="text-xs text-slate-500">{route ? money.format(Number(route.fee)) : ''}</p></td><td className="px-4 py-3">{assignment.pickup_stop || '—'} → {assignment.drop_stop || '—'}</td><td className="px-4 py-3">{assignment.active ? 'Active' : 'Inactive'}</td><td className="px-4 py-3"><button onClick={() => toggleAssignment.mutate({ id: assignment.id, active: !assignment.active })} className="rounded border border-slate-200 px-2 py-1 text-xs">{assignment.active ? 'Deactivate' : 'Reactivate'}</button></td></tr> })}</tbody></table></div>}</section>
    </div>
  )
}

function Summary({ label, value }: { label: string; value: string }) { return <article className="rounded-xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-2xl font-bold">{value}</p></article> }
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="block text-sm font-medium">{label}{children}</label> }
function Submit({ pending, text }: { pending: boolean; text: string }) { return <button disabled={pending} className="mt-5 flex items-center gap-2 rounded-lg bg-[#123b68] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><Plus size={16} />{pending ? 'Saving…' : text}</button> }
function Empty({ text }: { text: string }) { return <div className="grid min-h-32 place-items-center p-5 text-center text-sm text-slate-500"><div><Bus className="mx-auto mb-2 text-slate-400" />{text}</div></div> }
function ErrorPanel({ message }: { message: string }) { return <p role="alert" className="p-5 text-sm text-red-700">{message}</p> }
