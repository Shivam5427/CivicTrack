import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Sparkles, MapPin, Navigation, Search } from "lucide-react";
import { toast } from "sonner";
import { apiGet, apiPost, errorMessage } from "@/lib/api";
import type { ClassifyResult, Complaint, Project, Department, Paginated } from "@/lib/types";
import { CITY_CENTER } from "@/lib/format";
import { useMe } from "@/hooks/useMe";
import MapView from "@/components/Mapview";
import { ImageUploader } from "@/components/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, PageHeader, Panel } from "@/components/civic";
import type { StoredFile } from "@/lib/types";

const CATEGORIES=["Road/Pothole","Drainage","Garbage/Waste Management","Streetlight","Water Supply","Public Property Damage","Other"];

export default function ComplaintNew() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { isSignedIn, displayName } = useMe();
  const [form,setForm]=useState({title:"",description:"",category:"",location_name:"",latitude:String(CITY_CENTER[0]),longitude:String(CITY_CENTER[1]),ward:"",project_id:""});
  const [locationQuery, setLocationQuery] = useState("");
const [locationResults, setLocationResults] = useState<any[]>([]);
const [searchingLocation, setSearchingLocation] = useState(false);
const [locating, setLocating] = useState(false);
const [mapTarget, setMapTarget] = useState<[number, number] | null>(null);
  const [files,setFiles]=useState<StoredFile[]>([]);
  const [suggestion,setSuggestion]=useState<ClassifyResult|null>(null);
  const [suggesting,setSuggesting]=useState(false);
  const projects=useQuery({queryKey:["projects-all"],queryFn:()=>apiGet<Paginated<Project>>("/projects?page_size=100"),staleTime:60_000});
  const departments=useQuery({queryKey:["departments"],queryFn:()=>apiGet<Department[]>("/departments?page_size=100"),staleTime:120_000});

  const suggest=async()=>{
    const text=`${form.title}. ${form.description}`;
    if(text.trim().length<8) return;
    setSuggesting(true);
    try{const r=await apiPost<ClassifyResult>("/ai/classify",{text});setSuggestion(r);if(!form.category)setForm(f=>({...f,category:r.category}));}catch(e){toast.error(errorMessage(e));}
    finally{setSuggesting(false);}
  };
  const submit = useMutation({
  mutationFn: async () => {
    const complaint = await apiPost<Complaint>("/complaints", {
      title: form.title,
      description: form.description,
      category: form.category || "Other",
      location_name: form.location_name,
      latitude: Number(form.latitude),
      longitude: Number(form.longitude),
      ward: form.ward || null,
      project_id: form.project_id || null,
    });

    for (const file of files) {
      await apiPost(
        `/complaints/${complaint.id}/images?file_id=${file.id}&image_type=evidence`
      );
    }

    return complaint;
  },
  onSuccess: (c) => {
    toast.success(`Complaint filed: ${c.complaint_code}`);
    qc.invalidateQueries({ queryKey: ["complaints"] });
    navigate(`/complaints/${c.id}`);
  },
  onError: (e) => toast.error(errorMessage(e)),
});

  if(!isSignedIn) return <Panel title="Sign in required"><p className="text-sm text-slate-600">Please sign in to file a complaint.</p><Button onClick={()=>navigate("/sign-in")}>Sign in</Button></Panel>;
  const set=(k:string,v:string)=>setForm(f=>({...f,[k]:v}));

const selectLocation = (location: any) => {
  const lat = Number(location.lat);
  const lng = Number(location.lon);

  setForm(f => ({
    ...f,
    latitude: String(lat),
    longitude: String(lng),
    location_name: location.display_name,
  }));

  setMapTarget([lat, lng]);
  setLocationResults([]);
};

const searchLocation = async () => {
  const query = locationQuery.trim();

  if (!query) {
    toast.error("Enter an area, road, or landmark to search.");
    return;
  }

  setSearchingLocation(true);

  try {
    const params = new URLSearchParams({
      format: "jsonv2",
      q: query,
      countrycodes: "in",
      limit: "5",
    });

    const response = await fetch(
      `https://nominatim.openstreetmap.org/search?${params}`
    );

    if (!response.ok) throw new Error("Search unavailable");

    const results = await response.json();
    setLocationResults(results);

    if (results.length === 0) {
      toast.error("No locations found. Try a different search.");
    }
  } catch {
    toast.error("Location search failed. Please try again.");
  } finally {
    setSearchingLocation(false);
  }
};

const useCurrentLocation = () => {
  if (!navigator.geolocation) {
    toast.error("Geolocation is not supported by this browser.");
    return;
  }

  setLocating(true);

  navigator.geolocation.getCurrentPosition(
    async ({ coords }) => {
      const lat = coords.latitude;
      const lng = coords.longitude;

      setForm(f => ({
        ...f,
        latitude: String(lat),
        longitude: String(lng),
      }));

      setMapTarget([lat, lng]);

      try {
        const params = new URLSearchParams({
          format: "jsonv2",
          lat: String(lat),
          lon: String(lng),
        });

        const response = await fetch(
          `https://nominatim.openstreetmap.org/reverse?${params}`
        );

        if (response.ok) {
          const result = await response.json();

          if (result.display_name) {
            setForm(f => ({
              ...f,
              latitude: String(lat),
              longitude: String(lng),
              location_name: result.display_name,
            }));
          }
        }
      } catch {
        // Coordinates are still available; location name can be entered manually.
      }

      setLocating(false);
      toast.success("Current location selected.");
    },
    error => {
      setLocating(false);
      toast.error(
        error.code === error.PERMISSION_DENIED
          ? "Location permission denied. Allow browser location access."
          : "Could not get your location. Please try again."
      );
    },
    {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 60000,
    }
  );
};

  const suggestionDept=suggestion?.suggested_department_code
    ? (departments.data??[]).find(d=>d.code===suggestion.suggested_department_code)?.name ?? suggestion.suggested_department_code
    : null;
  const suggestionWhy=[suggestion?.fallback_reason,...(suggestion?.priority_reasons??[])].filter(Boolean).join(" · ");

  return (
    <div className="animate-rise">
      <PageHeader title="Report an issue" subtitle={`Filed as ${displayName}. Your complaint will be reviewed by a human before assignment.`} />
      <form onSubmit={e=>{e.preventDefault();submit.mutate();}} className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Panel title="Issue details" testId="complaint-form">
            <div className="space-y-4">
              <Field label="Title *"><Input value={form.title} onChange={e=>set("title",e.target.value)} minLength={5} maxLength={240} required placeholder="e.g. Deep pothole near the school gate" data-testid="complaint-title" /></Field>
              <Field label="Description *" hint="What is the issue, how long has it been there, and who is affected?"><Textarea rows={4} value={form.description} onChange={e=>set("description",e.target.value)} minLength={10} maxLength={4000} required data-testid="complaint-description" /></Field>
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-52 flex-1"><Field label="Category *"><select value={form.category} onChange={e=>set("category",e.target.value)} required className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm" data-testid="complaint-category">{CATEGORIES.map(c=><option key={c} value={c}>{c}</option>)}</select></Field></div>
                <Button type="button" variant="outline" size="sm" onClick={suggest} disabled={suggesting||form.title.length<3} data-testid="ai-suggest-button">{suggesting?<Loader2 className="size-4 animate-spin" />:<Sparkles className="size-4" />}Suggest with AI</Button>
              </div>
              {suggestion&&<div className="rounded-lg border border-violet-200 bg-violet-50 p-3 text-xs text-violet-900" data-testid="ai-suggestion-panel"><p className="font-semibold">AI suggestion: {suggestion.category} · {suggestion.suggested_priority} priority · {Math.round(suggestion.confidence*100)}% confidence</p>{suggestionDept&&<p className="mt-1">Suggested department: <span className="font-semibold">{suggestionDept}</span></p>}{suggestionWhy&&<p className="mt-1">{suggestionWhy}</p>}<p className="mt-1 text-violet-700">A human reviews this suggestion — you can change the category above.</p></div>}
              <Field label="Ward"><Input value={form.ward} onChange={e=>set("ward",e.target.value)} placeholder="e.g. Ward 12" /></Field>
              <Field label="Linked project"><select value={form.project_id} onChange={e=>set("project_id",e.target.value)} className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm"><option value="">— Not linked —</option>{(Array.isArray(projects.data)?projects.data:projects.data?.items??[]).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
            </div>
          </Panel>
          <Panel title="Photos" hint="Optional — add up to 4 photos."><ImageUploader files={files} onChange={setFiles} max={4} testId="complaint-photo-uploader" /></Panel>
        </div>
        <div className="space-y-5">
          
<Panel title="Location" hint="Use GPS, search an address, or click the map.">
  <div className="space-y-3">

    <Button
      type="button"
      variant="outline"
      className="w-full"
      onClick={useCurrentLocation}
      disabled={locating}
    >
      {locating
        ? <Loader2 className="mr-2 size-4 animate-spin" />
        : <Navigation className="mr-2 size-4" />}
      {locating ? "Getting location..." : "Use my current location"}
    </Button>

    <div className="flex gap-2">
      <Input
        value={locationQuery}
        onChange={e => setLocationQuery(e.target.value)}
        placeholder="Search area, road, sector or landmark"
        onKeyDown={e => {
          if (e.key === "Enter") {
            e.preventDefault();
            void searchLocation();
          }
        }}
      />

      <Button
        type="button"
        variant="outline"
        onClick={searchLocation}
        disabled={searchingLocation}
      >
        {searchingLocation
          ? <Loader2 className="size-4 animate-spin" />
          : <Search className="size-4" />}
      </Button>
    </div>

    {locationResults.length > 0 && (
      <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2">
        {locationResults.map((result: any, index: number) => (
          <button
            key={result.place_id ?? index}
            type="button"
            onClick={() => selectLocation(result)}
            className="flex w-full items-start gap-2 rounded-md p-2 text-left text-xs hover:bg-slate-100"
          >
            <MapPin className="mt-0.5 size-4 shrink-0 text-sky-600" />
            <span>{result.display_name}</span>
          </button>
        ))}
      </div>
    )}

    <MapView
      markers={[{
        id: "new",
        lat: Number(form.latitude),
        lng: Number(form.longitude),
        color: "#0284c7",
        kind: "complaint",
        popupHtml: "Issue location"
      }]}
      center={[
        Number(form.latitude) || CITY_CENTER[0],
        Number(form.longitude) || CITY_CENTER[1]
      ]}
      height={260}
      onPick={(lat, lng) => {
        set("latitude", String(lat));
        set("longitude", String(lng));
      }}
      picked={[Number(form.latitude), Number(form.longitude)]}
      flyTo={mapTarget}
      testId="complaint-form-map"
    />

    <Field label="Location name *">
      <Input
        value={form.location_name}
        onChange={e => set("location_name", e.target.value)}
        minLength={2}
        required
        placeholder="e.g. Sector 17, near bus stand"
        data-testid="complaint-location"
      />
    </Field>

    <div className="grid grid-cols-2 gap-2">
      <Field label="Latitude">
        <Input
          value={form.latitude}
          onChange={e => set("latitude", e.target.value)}
          data-testid="complaint-latitude"
        />
      </Field>

      <Field label="Longitude">
        <Input
          value={form.longitude}
          onChange={e => set("longitude", e.target.value)}
          data-testid="complaint-longitude"
        />
      </Field>
    </div>
  </div>
</Panel>
          <Button type="submit" className="w-full" disabled={submit.isPending} data-testid="complaint-submit">{submit.isPending?"Submitting…":"Submit complaint"}</Button>
          <p className="text-xs text-slate-500">By submitting you agree that this demo record will be stored with your account ID. All data is fictional.</p>
        </div>
      </form>
    </div>
  );
}
