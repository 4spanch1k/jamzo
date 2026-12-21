export function RushSteerButton({ label, disabled, press, arrow }: {
	label: string; disabled?: boolean; press: () => void; arrow?: string;
}) {
	return <button type="button" aria-label={label} disabled={disabled} style={{ touchAction: "manipulation" }}
		onPointerDown={(event) => { if (event.button === 0) press(); }}
		onClick={(event) => { if (event.detail === 0) press(); }}
	>{arrow ?? label}</button>;
}
