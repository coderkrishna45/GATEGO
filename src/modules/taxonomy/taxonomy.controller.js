const Question = require('../pyq/question.model');
const { sendError } = require('../../utils/http');

exports.getTree = async (req, res) => {
  try {
    const rows = await Question.aggregate([
      { $match: { status: 'PUBLISHED', awardAll: { $ne:true } } },
      {
        $group: {
          _id: {
            subject: '$taxonomy.subject',
            chapter: '$taxonomy.chapter',
            topic: '$taxonomy.topic',
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.subject': 1, '_id.chapter': 1, '_id.topic': 1 } },
    ]);

    res.status(200).json({
      success: true,
      data: rows.map((row) => ({
        subject: row._id.subject,
        chapter: row._id.chapter,
        topic: row._id.topic,
        count: row.count,
      })),
    });
  } catch (error) {
    sendError(res, error);
  }
};
