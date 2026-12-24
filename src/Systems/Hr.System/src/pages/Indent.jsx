import React, { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import toast from 'react-hot-toast';
import supabase from '../../../../core/config/supabaseClient';

const Indent = () => {
  const [showModal, setShowModal] = useState(false);
  const [formData, setFormData] = useState({
    post: '',
    gender: '',
    department: '',
    prefer: '',
    numberOfPost: '',
    competitionDate: '',
    socialSite: '',
    experience: '',
    socialSiteTypes: [],
  });
  const [indentData, setIndentData] = useState([]);
  const [tableLoading, setTableLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const socialSiteOptions = [
    'Instagram',
    'Facebook',
    'LinkedIn',
    'Naukri.com',
    'Indeed',
    'Apna',
    'WorkIndia',
    'Other',
  ];

  const fetchIndentData = async () => {
    setTableLoading(true);
    try {
      const { data, error } = await supabase
        .from('hr_indents')
        .select('*')
        .order('id', { ascending: true });

      if (error) throw error;

      const processedData = (data || []).map((row) => ({
        id: row.id,
        timestamp: row.created_at,
        indentNumber: row.indent_number,
        post: row.post,
        gender: row.gender,
        department: row.department,
        prefer: row.prefer,
        noOfPost: row.number_of_post,
        completionDate: row.completion_date,
        socialSite: row.social_site,
        experience: row.experience,
        socialSiteTypes: Array.isArray(row.social_site_types)
          ? row.social_site_types.join(', ')
          : row.social_site_types || '',
      }));

      setIndentData(processedData);
    } catch (error) {
      console.error('Error fetching indents:', error);
      toast.error('Failed to load indent data');
    } finally {
      setTableLoading(false);
    }
  };

  useEffect(() => {
    fetchIndentData();
  }, []);

  const generateIndentNumber = async () => {
    try {
      const { data, error } = await supabase
        .from('hr_indents')
        .select('indent_number');

      if (error) throw error;

      const maxNum = (data || []).reduce((max, row) => {
        const match = String(row.indent_number || '').match(/(\d+)$/);
        const num = match ? parseInt(match[1], 10) : 0;
        return num > max ? num : max;
      }, 0);

      return `REC-${String(maxNum + 1).padStart(2, '0')}`;
    } catch {
      return `REC-${String(indentData.length + 1).padStart(2, '0')}`;
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSocialSiteTypeChange = (site) => {
    setFormData((prev) => {
      const exists = prev.socialSiteTypes.includes(site);
      return {
        ...prev,
        socialSiteTypes: exists
          ? prev.socialSiteTypes.filter((s) => s !== site)
          : [...prev.socialSiteTypes, site],
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (
      !formData.post ||
      !formData.gender ||
      !formData.numberOfPost ||
      !formData.competitionDate ||
      !formData.socialSite
    ) {
      toast.error('Please fill all required fields');
      return;
    }

    if (formData.prefer === 'Experience' && !formData.experience) {
      toast.error('Please enter required experience');
      return;
    }

    if (formData.socialSite === 'Yes' && formData.socialSiteTypes.length === 0) {
      toast.error('Please select at least one social site');
      return;
    }

    setSubmitting(true);
    try {
      const indentNumber = await generateIndentNumber();

      const { error: insertError } = await supabase.from('hr_indents').insert([
        {
          indent_number: indentNumber,
          post: formData.post,
          gender: formData.gender,
          department: formData.department || null,
          prefer: formData.prefer || null,
          experience: formData.prefer === 'Experience' ? formData.experience : null,
          number_of_post: parseInt(formData.numberOfPost, 10) || 1,
          completion_date: formData.competitionDate,
          social_site: formData.socialSite,
          social_site_types: formData.socialSite === 'Yes' ? formData.socialSiteTypes : [],
          status: 'NeedMore',
        },
      ]);

      if (insertError) throw insertError;

      toast.success(`Indent ${indentNumber} created successfully!`);
      setFormData({
        post: '',
        gender: '',
        department: '',
        prefer: '',
        numberOfPost: '',
        competitionDate: '',
        socialSite: '',
        experience: '',
        socialSiteTypes: [],
      });
      setShowModal(false);
      await fetchIndentData();
    } catch (error) {
      console.error('Insert error:', error);
      toast.error('Failed to insert: ' + (error.message || 'Unknown error'));
    } finally {
      setSubmitting(false);
    }
  };

  const formatDisplayDate = (dateStr) => {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-GB');
  };

  return (
    <div className="space-y-3 w-full">
      <div className="bg-white border border-[#E8DFD3] rounded-2xl shadow-xs overflow-hidden">
        <div className="p-3 sm:p-4 border-b border-[#E8DFD3] bg-[#FAF8F5] flex items-center justify-between gap-2.5">
          <div>
            <h1 className="font-serif text-lg sm:text-xl font-bold text-[#431021]">Indent Management</h1>
            <p className="text-xs text-stone-500 mt-0.5 hidden sm:block">Create and track open position requirements</p>
          </div>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#5B172E] hover:bg-[#431021] text-white text-xs font-bold shadow-xs cursor-pointer transition-colors shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Indent</span>
          </button>
        </div>

        <div className="overflow-x-auto p-2.5 sm:p-3.5">
          <table className="w-full min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">Indent Number</th>
                <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">Post</th>
                <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">Gender</th>
                <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">Department</th>
                <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">Prefer</th>
                <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">Experience</th>
                <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">No. Of Post</th>
                <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">Completion Date</th>
                <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">Social Site</th>
                <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">Social Site Types</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white">
              {tableLoading ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-gray-400">
                    Loading indent data...
                  </td>
                </tr>
              ) : indentData.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-gray-400">
                    No indents found.
                  </td>
                </tr>
              ) : (
                indentData.map((item) => (
                  <tr key={item.id || item.indentNumber} className="hover:bg-gray-50">
                    <td className="px-4 py-2 font-medium text-gray-900">{item.indentNumber}</td>
                    <td className="px-4 py-2 text-gray-700">{item.post}</td>
                    <td className="px-4 py-2 text-gray-700">{item.gender}</td>
                    <td className="px-4 py-2 text-gray-700">{item.department || '—'}</td>
                    <td className="px-4 py-2 text-gray-700">{item.prefer || '—'}</td>
                    <td className="px-4 py-2 text-gray-700">{item.experience || '—'}</td>
                    <td className="px-4 py-2 text-gray-700">{item.noOfPost || '—'}</td>
                    <td className="px-4 py-2 text-gray-700">{formatDisplayDate(item.completionDate)}</td>
                    <td className="px-4 py-2 text-gray-700">{item.socialSite}</td>
                    <td className="px-4 py-2 text-gray-700">{item.socialSiteTypes || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 backdrop-blur-xs p-2.5 sm:p-4">
          <div className="bg-white rounded-2xl w-full max-w-3xl max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl border border-[#E8DFD3]">
            <div className="px-4 py-3 border-b border-[#E8DFD3] bg-[#FAF6F0] flex items-center justify-between shrink-0">
              <h3 className="font-serif text-base sm:text-lg font-bold text-[#431021]">Create New Indent</h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg text-stone-500 hover:bg-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-3.5 sm:p-5 space-y-3.5 text-sm overflow-y-auto flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Post *</label>
                  <input
                    type="text"
                    name="post"
                    value={formData.post}
                    onChange={handleInputChange}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-[#5B172E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Gender *</label>
                  <select
                    name="gender"
                    value={formData.gender}
                    onChange={handleInputChange}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-[#5B172E]"
                  >
                    <option value="">Select Gender</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Any">Any</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Department</label>
                  <input
                    type="text"
                    name="department"
                    value={formData.department}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-[#5B172E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Prefer</label>
                  <select
                    name="prefer"
                    value={formData.prefer}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-[#5B172E]"
                  >
                    <option value="">Select Preference</option>
                    <option value="Fresher">Fresher</option>
                    <option value="Experience">Experience</option>
                  </select>
                </div>
                {formData.prefer === 'Experience' && (
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">Experience *</label>
                    <input
                      type="text"
                      name="experience"
                      value={formData.experience}
                      onChange={handleInputChange}
                      placeholder="e.g. 2 years"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-[#5B172E]"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Number of Post *</label>
                  <input
                    type="number"
                    name="numberOfPost"
                    min="1"
                    value={formData.numberOfPost}
                    onChange={handleInputChange}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-[#5B172E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Completion Date *</label>
                  <input
                    type="date"
                    name="competitionDate"
                    value={formData.competitionDate}
                    onChange={handleInputChange}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-[#5B172E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Social Site *</label>
                  <select
                    name="socialSite"
                    value={formData.socialSite}
                    onChange={handleInputChange}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-[#5B172E]"
                  >
                    <option value="">Select</option>
                    <option value="Yes">Yes</option>
                    <option value="No">No</option>
                  </select>
                </div>
              </div>

              {formData.socialSite === 'Yes' && (
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">Social Site Types *</label>
                  <div className="flex flex-wrap gap-2">
                    {socialSiteOptions.map((site) => (
                      <label
                        key={site}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-gray-200 text-xs cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={formData.socialSiteTypes.includes(site)}
                          onChange={() => handleSocialSiteTypeChange(site)}
                        />
                        <span>{site}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-[#5B172E] hover:bg-[#431021] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Submitting...' : 'Submit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Indent;
