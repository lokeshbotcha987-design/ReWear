import { Link } from 'react-router-dom';

export default function AcceptanceRulesPage() {
  return (
    <div className="container py-4" style={{ maxWidth: 820 }}>
      <h1 className="h2 mb-2">Donation Acceptance Rules</h1>
      <p className="text-muted mb-4">
        Following these one-page rules helps partner organizations sort quickly and keeps dignity first.
      </p>

      <div className="row g-3 mb-4">
        <div className="col-sm-6">
          <figure className="rw-card overflow-hidden mb-0">
            <img
              src="/images/donation-bundle.jpg"
              alt="Neatly folded clean garments packed inside a cardboard donation box"
              className="rw-rules-photo"
            />
            <figcaption className="small text-muted px-3 py-2">
              Fold clean, dry everyday clothes neatly before drop-off.
            </figcaption>
          </figure>
        </div>
        <div className="col-sm-6">
          <figure className="rw-card overflow-hidden mb-0">
            <img
              src="/images/sorting-rack.jpg"
              alt="Freshly pressed shirts and trousers hung neatly by category"
              className="rw-rules-photo"
            />
            <figcaption className="small text-muted px-3 py-2">
              Group similar categories together to speed up inspection.
            </figcaption>
          </figure>
        </div>
      </div>

      <div className="row g-3 mb-4">
        <div className="col-md-6">
          <div className="rw-card p-4 h-100 border-success">
            <h2 className="h5 text-success mb-3">Please donate</h2>
            <ul className="mb-0 d-grid gap-2">
              <li>Clean, freshly washed everyday clothes</li>
              <li>Working zippers, buttons, and elastic</li>
              <li>Sarees, churidars, shirts, trousers, jackets, kids wear, uniforms</li>
              <li>No major stains, mildew, or torn seams</li>
              <li>Sort similar categories together before drop-off when possible</li>
            </ul>
          </div>
        </div>
        <div className="col-md-6">
          <div className="rw-card p-4 h-100 border-danger">
            <h2 className="h5 text-danger mb-3">Please do not donate</h2>
            <ul className="mb-0 d-grid gap-2">
              <li>Torn, heavily stained, damp, or faded items</li>
              <li>Used undergarments or soiled bedding</li>
              <li>Items with broken closures that cannot be worn immediately</li>
              <li>Photos containing people — photograph clothes only</li>
            </ul>
          </div>
        </div>
      </div>

      <div className="rw-card p-4 mb-4">
        <h2 className="h5 mb-2">Privacy &amp; Safety Commitments</h2>
        <ul className="mb-0 d-grid gap-2 text-muted">
          <li>We never store recipient names or photographs. Distribution records track counts, date, and program only.</li>
          <li>Please upload photos of garments laid flat or folded — never include people’s faces.</li>
        </ul>
      </div>

      <Link className="btn btn-rw" to="/donate">
        Offer a donation
      </Link>
    </div>
  );
}
