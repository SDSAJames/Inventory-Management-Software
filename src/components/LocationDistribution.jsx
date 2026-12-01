import DistributionChart from './DistributionChart';

export default function LocationDistribution({ onSelectLocation, ...props }) {
  return <DistributionChart {...props} onItemSelect={onSelectLocation} collapsedLegendLimit={5} label="Asset locations" emptyMessage="No assets to display by location." />;
}
