import { Icon } from "./CareIcon";

export default function EmergencyCall() {
  return (
    <section className="card emergency-card" aria-label="Emergency call">
      <div className="emergency-symbol">
        <Icon name="call" size={22} />
      </div>
      <div>
        <h2>Emergency assistance</h2>
        <p>In India, dial 112. Elsewhere, use your local emergency number.</p>
        <small>
          Opens the dialer on supported devices. If needed, use a phone.
          AyuSphere does not dispatch ambulances.
        </small>
        <a className="ambulance-link" href="tel:108">
          Ambulance 108 where available in India
        </a>
      </div>
      <a className="btn emergency-button" href="tel:112">
        Call 112 in India <Icon name="northeast" size={15} />
      </a>
    </section>
  );
}
